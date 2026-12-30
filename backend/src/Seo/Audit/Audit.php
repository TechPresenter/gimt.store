<?php
declare(strict_types=1);

namespace Gimt\Seo\Audit;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Seo\Robots;
use Gimt\Seo\SeoSettings;

/**
 * The site check. It visits the pages of the sitemap and every page they link to, one after the other. The work is cut
 * into slices, so the admin panel, cron and the console can all push the same check forward; it survives a crash.
 */
final class Audit
{
    public const MAX_PAGES = 5000;

    private const RUNNING = "'queued', 'crawling', 'images'";
    private const CLAIM_SECONDS = 180;
    private const MAX_ATTEMPTS = 2;
    private const MAX_FAILURES = 5;
    private const MAX_IMAGES = 400;
    private const MAX_LIST_PAGE = 50;
    /** Clicks from the homepage within which every page is read, in the sitemap or not. */
    private const NEAR = 3;
    private const HEAVY_IMAGE = 300_000;
    private const SITEMAP_BYTES = 20_000_000;

    private function __construct(private array $audit, private readonly float $deadline)
    {
    }

    /** @throws ApiException conflict while another check is running */
    public static function start(?int $userId, ?int $maxPages = null): int
    {
        $settings = SeoSettings::get('audit');
        return Db::tx(static function () use ($userId, $maxPages, $settings): int {
            Db::all('SELECT id FROM seo_audits ORDER BY id DESC LIMIT 1 FOR UPDATE');
            if (self::running() !== null) {
                throw ApiException::conflict('A check is already running.');
            }
            return Db::insert('seo_audits', [
                'started_by' => $userId,
                'max_pages' => min(self::MAX_PAGES, max(1, $maxPages ?? $settings['max_pages'])),
                'delay_ms' => $settings['delay_ms'],
            ]);
        });
    }

    public static function running(): ?int
    {
        return Db::value('SELECT id FROM seo_audits WHERE status IN (' . self::RUNNING . ') ORDER BY id LIMIT 1');
    }

    /** Continues a check for about $seconds. Does nothing while somebody else is working on it. */
    public static function work(int $id, float $seconds): void
    {
        $claimed = Db::exec(
            'UPDATE seo_audits SET claimed_until = NOW() + INTERVAL ? SECOND WHERE id = ? AND status IN (' . self::RUNNING . ') AND (claimed_until IS NULL OR claimed_until < NOW())',
            [self::CLAIM_SECONDS, $id],
        );
        if ($claimed === 0) {
            return;
        }
        try {
            $worker = new self(Db::one('SELECT * FROM seo_audits WHERE id = ?', [$id]), microtime(true) + $seconds);
            $worker->run();
        } finally {
            Db::update('seo_audits', ['claimed_until' => null], ['id' => $id]);
        }
    }

    /** Ends a check early; what was read so far is evaluated. */
    public static function stop(int $id): void
    {
        $stopped = Db::exec("UPDATE seo_audits SET status = 'stopped', finished_at = NOW() WHERE id = ? AND status IN (" . self::RUNNING . ')', [$id]);
        if ($stopped > 0) {
            Report::write($id, false);
        }
    }

    private function run(): void
    {
        if ($this->audit['status'] === 'queued') {
            $this->prepare();
        }
        while ($this->audit['status'] === 'crawling' && $this->hasTime()) {
            $this->nextPage();
        }
        while ($this->audit['status'] === 'images' && $this->hasTime()) {
            $this->nextImage();
        }
    }

    /** Somebody may have stopped the check meanwhile. */
    private function hasTime(): bool
    {
        return microtime(true) < $this->deadline && Db::value('SELECT status FROM seo_audits WHERE id = ?', [$this->audit['id']]) === $this->audit['status'];
    }

    // ── Start: robots.txt and sitemap ───────────────────────

    private function prepare(): void
    {
        $robots = Fetcher::get('/robots.txt');
        $text = $robots['status'] === 200 ? $robots['body'] : '';
        $files = array_values(array_filter(array_map(Fetcher::path(...), Robots::sitemaps($text)))) ?: ['/sitemap.xml'];
        $paths = [];
        $isRead = false;
        $counts = [];
        for ($i = 0; $i < count($files) && $i < 100; $i++) {
            $file = Fetcher::get($files[$i], maxBytes: self::SITEMAP_BYTES);
            if ($file['status'] !== 200) {
                continue;
            }
            $isRead = true;
            preg_match_all('#<loc>\s*([^<]+?)\s*</loc>#', $file['body'], $m);
            $found = array_values(array_filter(array_map(static fn (string $url): ?string => Fetcher::path(html_entity_decode($url, ENT_QUOTES | ENT_XML1)), $m[1])));
            if (str_contains($file['body'], '<sitemapindex')) {
                array_push($files, ...array_diff($found, $files));
            } else {
                $counts[basename($files[$i])] = count($found);
                array_push($paths, ...$found);
            }
        }
        $id = $this->audit['id'];
        Db::tx(function () use ($id, $paths): void {
            Db::exec("INSERT INTO seo_audit_pages (audit_id, path, path_hash, depth) VALUES (?, '/', SHA1('/'), 0) ON DUPLICATE KEY UPDATE depth = 0", [$id]);
            foreach (array_chunk(array_slice(array_unique($paths), 0, $this->audit['max_pages'] * 2), 500) as $chunk) {
                $chunk = array_values(array_filter($chunk, static fn (string $path): bool => mb_strlen($path) <= 500));
                Db::exec(
                    'INSERT INTO seo_audit_pages (audit_id, path, path_hash, in_sitemap) VALUES ' . implode(', ', array_fill(0, count($chunk), '(?, ?, SHA1(?), 1)')) . ' ON DUPLICATE KEY UPDATE in_sitemap = 1',
                    array_merge(...array_map(static fn (string $path): array => [$id, $path, $path], $chunk)),
                );
            }
        });
        $this->save([
            'status' => 'crawling',
            'site' => ['robots' => $text, 'robots_status' => $robots['status'], 'sitemap_ok' => $isRead, 'sitemap_urls' => count(array_unique($paths)), 'sitemap_files' => $counts],
        ]);
    }

    // ── Pages ───────────────────────────────────────────────

    private function nextPage(): void
    {
        // Pages near the homepage first, then the rest of the sitemap. Deep addresses the sitemap does not know come last:
        // a page that invents endless links must not use up the limit.
        $page = $this->audit['pages_done'] >= $this->audit['max_pages'] ? null : Db::one(
            "SELECT id, path, depth, in_sitemap, attempts FROM seo_audit_pages WHERE audit_id = ? AND state = 'waiting' ORDER BY in_sitemap = 0 AND COALESCE(depth, 99) > " . self::NEAR . ', depth IS NULL, depth, id LIMIT 1',
            [$this->audit['id']],
        );
        if ($page === null) {
            $this->save(['status' => 'images']);
            return;
        }
        if (!Robots::allowed($this->robots(), 'Googlebot', $page['path'])) {
            Db::update('seo_audit_pages', ['state' => 'blocked'], ['id' => $page['id']]);
            return;
        }
        // Counted before the request: a page that crashes the check is not tried for ever.
        Db::update('seo_audit_pages', ['attempts' => $page['attempts'] + 1], ['id' => $page['id']]);
        $answer = Fetcher::get($page['path']);
        $isBusy = in_array($answer['status'], [0, 429, 503], true);
        $this->save(['failures' => $isBusy ? $this->audit['failures'] + 1 : 0]);
        if ($isBusy && $this->audit['failures'] >= self::MAX_FAILURES) {
            $this->save(['status' => 'failed', 'message' => 'The shop did not answer ' . self::MAX_FAILURES . ' times in a row. Check that it is running, then start again.', 'finished_at' => date('Y-m-d H:i:s')]);
            return;
        }
        // An error may be over in a moment, for example during an update, so it gets a second chance.
        $isFailed = $isBusy || $answer['status'] >= 500;
        if (!$isFailed || $page['attempts'] + 1 >= self::MAX_ATTEMPTS) {
            $this->read($page, $answer);
        }
        usleep(1000 * ($isFailed ? 2000 : $this->audit['delay_ms']));
    }

    private function read(array $page, array $answer): void
    {
        $status = $answer['status'];
        $row = ['state' => 'done', 'status' => $status, 'answer_ms' => $answer['ms'], 'bytes' => $answer['bytes']];
        $issues = [];
        $links = [];
        $images = [];
        if ($status >= 300 && $status < 400) {
            $target = Fetcher::path($answer['headers']['location'] ?? '', $page['path']);
            $row['redirect_to'] = $target ?? mb_substr($answer['headers']['location'] ?? '', 0, 500);
            $links = $target === null ? [] : [$target];
        } elseif ($status === 200 && str_contains($answer['headers']['content-type'] ?? '', 'html')) {
            $facts = PageReader::read($answer['body'], $page['path'], $answer['headers']['x-robots-tag'] ?? '');
            $issues = Rules::check($facts, ['path' => $page['path'], 'ms' => $answer['ms'], 'bytes' => $answer['bytes']]);
            $canonical = $facts['canonical'] === null ? null : Fetcher::path($facts['canonical']);
            $row += [
                'title' => mb_substr($facts['title'] ?? '', 0, 500) ?: null,
                'words' => $facts['words'],
                'indexable' => !Rules::isHidden($facts) && ($canonical === null || $canonical === $page['path']),
            ];
            $links = [...$facts['links'], ...$facts['menu']];
            $images = array_map(static fn (array $image): string => $image['src'], $facts['images']);
            $facts['images'] = ['count' => count($images), 'without_alt' => array_values(array_column(array_filter($facts['images'], static fn (array $i): bool => $i['alt'] === null), 'src'))];
            $row['facts'] = ['canonical_path' => $canonical] + $facts;
        }
        Db::tx(function () use ($page, $row, $issues, $links, $images): void {
            Db::update('seo_audit_pages', $row, ['id' => $page['id']]);
            Db::insertMany('seo_audit_issues', array_map(
                fn (array $issue): array => ['audit_id' => $this->audit['id'], 'page_id' => $page['id'], 'code' => $issue[0], 'detail' => $issue[1] === null ? null : mb_substr($issue[1], 0, 500)],
                $issues,
            ));
            $this->follow($links, ($page['depth'] ?? 1000) + 1);
            $this->collect($images, $page['id']);
        });
        $this->save(['pages_done' => $this->audit['pages_done'] + 1]);
    }

    /** Adds linked pages to the queue. Addresses closed by robots.txt are left alone. */
    private function follow(array $links, int $depth): void
    {
        $links = array_values(array_filter(array_unique($links), fn (string $path): bool => mb_strlen($path) <= 500
            && preg_match('#\.(?!html?$)[a-z0-9]{2,5}$#i', strtok($path, '?')) !== 1
            && (int) substr(strrchr($path, '=') ?: '=0', 1) <= self::MAX_LIST_PAGE
            && Robots::allowed($this->robots(), 'Googlebot', $path)));
        if ($links === []) {
            return;
        }
        $id = $this->audit['id'];
        $known = Db::pairs('SELECT path, id FROM seo_audit_pages WHERE audit_id = ? AND path_hash IN (' . Db::in($links) . ')', [$id, ...array_map(sha1(...), $links)]);
        if ($known !== [] && $depth < 1000) {
            Db::exec('UPDATE seo_audit_pages SET depth = ? WHERE id IN (' . Db::in($known) . ') AND (depth IS NULL OR depth > ?)', [$depth, ...array_values($known), $depth]);
        }
        $new = array_values(array_filter($links, static fn (string $path): bool => !isset($known[$path])));
        // A page that invents endless addresses fills the queue no further than this.
        $room = $this->audit['max_pages'] * 2 - Db::value('SELECT COUNT(*) FROM seo_audit_pages WHERE audit_id = ?', [$id]);
        Db::insertMany('seo_audit_pages', array_map(
            static fn (string $path): array => ['audit_id' => $id, 'path' => $path, 'path_hash' => sha1($path), 'depth' => $depth < 1000 ? $depth : null],
            array_slice($new, 0, max(0, $room)),
        ));
    }

    /** Remembers the pictures of the shop for the size check. */
    private function collect(array $sources, int $pageId): void
    {
        $paths = [];
        foreach ($sources as $src) {
            parse_str((string) parse_url($src, PHP_URL_QUERY), $query);
            $path = Fetcher::path(str_contains($src, '/_next/image') && is_string($query['url'] ?? null) ? $query['url'] : $src);
            if ($path !== null && mb_strlen($path) <= 500) {
                $paths[$path] = [$this->audit['id'], $pageId, $path, $path];
            }
        }
        $room = self::MAX_IMAGES - Db::value('SELECT COUNT(*) FROM seo_audit_images WHERE audit_id = ?', [$this->audit['id']]);
        $rows = array_slice(array_values($paths), 0, max(0, $room));
        if ($rows !== []) {
            Db::exec('INSERT IGNORE INTO seo_audit_images (audit_id, page_id, path, path_hash) VALUES ' . implode(', ', array_fill(0, count($rows), '(?, ?, ?, SHA1(?))')), array_merge(...$rows));
        }
    }

    // ── Pictures and end ────────────────────────────────────

    private function nextImage(): void
    {
        $image = Db::one('SELECT id, page_id, path FROM seo_audit_images WHERE audit_id = ? AND status IS NULL ORDER BY id LIMIT 1', [$this->audit['id']]);
        if ($image === null) {
            Report::write($this->audit['id'], Db::value("SELECT COUNT(*) FROM seo_audit_pages WHERE audit_id = ? AND state = 'waiting'", [$this->audit['id']]) === 0);
            $this->save(['status' => 'finished', 'finished_at' => date('Y-m-d H:i:s')]);
            return;
        }
        $answer = Fetcher::get($image['path'], 'HEAD');
        Db::update('seo_audit_images', ['status' => $answer['status'], 'bytes' => $answer['bytes']], ['id' => $image['id']]);
        $issue = match (true) {
            $answer['status'] !== 200 => ['image_broken', "{$image['path']} (" . ($answer['status'] ?: 'no answer') . ')'],
            $answer['bytes'] > self::HEAVY_IMAGE => ['image_heavy', $image['path'] . ': ' . round($answer['bytes'] / 1000) . ' KB'],
            default => null,
        };
        if ($issue !== null) {
            Db::insert('seo_audit_issues', ['audit_id' => $this->audit['id'], 'page_id' => $image['page_id'], 'code' => $issue[0], 'detail' => mb_substr($issue[1], 0, 500)]);
        }
        usleep(500 * $this->audit['delay_ms']);
    }

    private function robots(): string
    {
        $site = $this->audit['site'];
        return (is_string($site) ? json_decode($site, true) : $site)['robots'] ?? '';
    }

    private function save(array $fields): void
    {
        Db::update('seo_audits', $fields, ['id' => $this->audit['id']]);
        $this->audit = $fields + $this->audit;
    }
}
