<?php
declare(strict_types=1);

namespace Gimt\Seo\Audit;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Seo\Site;

/** The end of a site check: problems that need the whole picture, scores, and the comparison with the check before. */
final class Report
{
    private const MAX_CLICKS = 4;
    private const MAX_HOPS = 10;
    /** Details of older checks are deleted; their score stays for the trend. */
    private const KEEP_DETAILS = 5;

    /** @var array<int, array> page rows by id */
    private array $pages = [];
    /** @var array<string, int> */
    private array $ids = [];
    /** @var list<array{?int, string, ?string}> page id, code, detail */
    private array $issues = [];

    private function __construct(private readonly int $audit)
    {
    }

    /** @param bool $isComplete false when pages were left unread, so "no page links here" cannot be known */
    public static function write(int $audit, bool $isComplete): void
    {
        $report = new self($audit);
        $report->load();
        $links = $report->countLinks();
        $report->site();
        $report->addresses();
        $report->linkProblems($links);
        $report->places($isComplete);
        $report->duplicates();
        Db::tx(static function () use ($report): void {
            $report->save();
            $report->compare();
            $report->score();
        });
        self::tidy($audit);
    }

    private function load(): void
    {
        foreach (Db::all(
            "SELECT id, path, state, status, redirect_to, in_sitemap, indexable, title, JSON_VALUE(facts, '$.description') AS description,
                JSON_VALUE(facts, '$.canonical_path') AS canonical, JSON_VALUE(facts, '$.robots') AS robots, facts IS NULL AS is_file
             FROM seo_audit_pages WHERE audit_id = ?",
            [$this->audit],
        ) as $row) {
            $this->pages[$row['id']] = $row + ['inlinks' => 0, 'content_links' => 0, 'depth' => null];
            $this->ids[$row['path']] = $row['id'];
        }
    }

    /**
     * Counts who links to whom and measures the clicks from the homepage.
     *
     * @return array<int, array{content: list<int>, menu: list<int>}> page ids by page id
     */
    private function countLinks(): array
    {
        $links = [];
        foreach (Db::each("SELECT id, JSON_EXTRACT(facts, '$.links') AS links, JSON_EXTRACT(facts, '$.menu') AS menu FROM seo_audit_pages WHERE audit_id = ? AND facts IS NOT NULL", [$this->audit]) as $row) {
            foreach (['content' => $row['links'], 'menu' => $row['menu']] as $place => $json) {
                $links[$row['id']][$place] = array_values(array_intersect_key($this->ids, array_flip(json_decode($json, true))));
            }
        }
        foreach ($links as $places) {
            foreach ($places as $place => $targets) {
                foreach ($targets as $target) {
                    $this->pages[$target]['inlinks']++;
                    $this->pages[$target]['content_links'] += $place === 'content' ? 1 : 0;
                }
            }
        }
        $queue = [$this->ids['/']];
        $this->pages[$this->ids['/']]['depth'] = 0;
        for ($i = 0; $i < count($queue); $i++) {
            $page = $this->pages[$queue[$i]];
            $moved = $this->ids[$page['redirect_to'] ?? ''] ?? null; // a redirect is not another click
            $next = array_fill_keys([...$links[$page['id']]['content'] ?? [], ...$links[$page['id']]['menu'] ?? []], $page['depth'] + 1);
            foreach (($moved === null ? [] : [$moved => $page['depth']]) + $next as $id => $depth) {
                if ($this->pages[$id]['depth'] === null) {
                    $this->pages[$id]['depth'] = $depth;
                    $queue[] = $id;
                }
            }
        }
        return $links;
    }

    private function site(): void
    {
        $site = json_decode(Db::value('SELECT site FROM seo_audits WHERE id = ?', [$this->audit]) ?? '{}', true);
        if (($site['robots_status'] ?? 200) !== 200) {
            $this->add(null, 'robots_missing', 'It answers with status ' . $site['robots_status']);
        }
        if (!($site['sitemap_ok'] ?? true)) {
            $this->add(null, 'sitemap_missing');
        }
        if (Site::isPublic() && !Config::isHttps()) {
            $this->add(null, 'no_https');
        }
    }

    /** Status codes, redirects, canonical links and the contradictions with the sitemap. */
    private function addresses(): void
    {
        foreach ($this->pages as $id => $page) {
            $status = $page['status'];
            if ($page['state'] === 'blocked') {
                if ($page['in_sitemap']) {
                    $this->add($id, 'blocked_by_robots');
                }
                continue;
            }
            if ($status === null) {
                continue;
            }
            if ($status === 0 || $status >= 500) {
                $this->add($id, 'page_error', $status === 0 ? 'No answer' : "Status $status");
            } elseif ($status >= 400 && $page['in_sitemap']) {
                $this->add($id, 'page_missing', "Status $status");
            } elseif ($status >= 300 && $status < 400) {
                $this->redirect($page);
            } elseif ($status === 200) {
                $this->mainAddress($page);
            }
        }
    }

    private function redirect(array $page): void
    {
        $steps = [$page['path']];
        for ($next = $page; ($next['status'] ?? 0) >= 300 && $next['status'] < 400 && count($steps) <= self::MAX_HOPS;) {
            $isLoop = in_array($next['redirect_to'], $steps, true);
            $steps[] = $next['redirect_to'];
            if ($isLoop) {
                $this->add($page['id'], 'redirect_loop', implode(' → ', $steps));
                return;
            }
            $next = $this->pages[$this->ids[$next['redirect_to']] ?? 0] ?? [];
        }
        if (count($steps) > 2) {
            $this->add($page['id'], 'redirect_chain', implode(' → ', $steps));
        }
        if ($page['in_sitemap']) {
            $this->add($page['id'], 'redirect_in_sitemap', 'It leads to ' . end($steps));
        }
    }

    private function mainAddress(array $page): void
    {
        $isHidden = Rules::isHidden(['robots' => $page['robots'] ?? '']);
        if ($isHidden) {
            if ($page['in_sitemap'] && $page['path'] !== '/') {
                $this->add($page['id'], 'noindex_in_sitemap');
            }
            return;
        }
        if ($page['canonical'] === null || $page['canonical'] === $page['path']) {
            return;
        }
        $target = $this->pages[$this->ids[$page['canonical']] ?? 0] ?? null;
        if ($target !== null && $target['status'] !== null && ($target['status'] !== 200 || Rules::isHidden(['robots' => $target['robots'] ?? '']))) {
            $this->add($page['id'], 'canonical_broken', "It names {$page['canonical']}");
        } elseif ($page['in_sitemap']) {
            $this->add($page['id'], 'canonical_elsewhere', "It names {$page['canonical']}");
        }
    }

    /** @param array<int, array{content: list<int>, menu: list<int>}> $links */
    private function linkProblems(array $links): void
    {
        foreach ($links as $id => $places) {
            // The menu and footer are the same everywhere, so their links are reported once, on the homepage.
            $targets = $places['content'];
            $menu = $this->pages[$id]['path'] === '/' ? array_diff($places['menu'], $targets) : [];
            foreach ([...array_map(static fn (int $t): array => [$t, ''], $targets), ...array_map(static fn (int $t): array => [$t, 'Menu or footer: '], $menu)] as [$target, $place]) {
                $page = $this->pages[$target];
                // A page that fails is a problem of that page, not of the links to it.
                if ($page['status'] === null || $page['status'] === 0 || $page['status'] >= 500) {
                    continue;
                }
                if ($page['status'] >= 400) {
                    $this->add($id, 'broken_link', $place . $page['path']);
                } elseif ($page['status'] >= 300) {
                    $this->add($id, 'link_to_redirect', "$place{$page['path']} → {$page['redirect_to']}");
                }
            }
        }
    }

    private function places(bool $isComplete): void
    {
        foreach ($this->pages as $id => $page) {
            if (!$page['indexable'] || $page['path'] === '/') {
                continue;
            }
            if ($isComplete && $page['in_sitemap'] && $page['inlinks'] === 0) {
                $this->add($id, 'orphan');
            } elseif ($page['depth'] !== null && $page['depth'] > self::MAX_CLICKS) {
                $this->add($id, 'deep', "{$page['depth']} clicks");
            }
        }
    }

    private function duplicates(): void
    {
        foreach (['title', 'description'] as $field) {
            $groups = [];
            foreach ($this->pages as $id => $page) {
                if ($page['indexable'] && ($page[$field] ?? '') !== '' && !str_contains($page['path'], '?')) {
                    $groups[mb_strtolower($page[$field])][] = $id;
                }
            }
            foreach (array_filter($groups, static fn (array $ids): bool => count($ids) > 1) as $ids) {
                foreach ($ids as $id) {
                    $others = array_values(array_diff($ids, [$id]));
                    $names = implode(', ', array_map(fn (int $other): string => $this->pages[$other]['path'], array_slice($others, 0, 3)));
                    $this->add($id, "{$field}_duplicate", 'Same as ' . $names . (count($others) > 3 ? ' and ' . (count($others) - 3) . ' more' : ''));
                }
            }
        }
    }

    private function add(?int $page, string $code, ?string $detail = null): void
    {
        $this->issues[] = [$page, $code, $detail];
    }

    // ── Results ─────────────────────────────────────────────

    private function save(): void
    {
        Db::insertMany('seo_audit_issues', array_map(fn (array $issue): array => [
            'audit_id' => $this->audit,
            'page_id' => $issue[0],
            'code' => $issue[1],
            'detail' => $issue[2] === null ? null : mb_substr($issue[2], 0, 500),
        ], $this->issues));
    }

    private function compare(): void
    {
        $before = $this->previous();
        if ($before === null) {
            return;
        }
        Db::exec(
            'UPDATE seo_audit_issues i LEFT JOIN seo_audit_pages p ON p.id = i.page_id
             SET i.is_new = 1
             WHERE i.audit_id = ? AND NOT EXISTS (
                SELECT 1 FROM (
                    SELECT o.code, op.path_hash FROM seo_audit_issues o LEFT JOIN seo_audit_pages op ON op.id = o.page_id WHERE o.audit_id = ?
                ) old WHERE old.code = i.code AND old.path_hash <=> p.path_hash
             )',
            [$this->audit, $before],
        );
    }

    private function score(): void
    {
        $id = $this->audit;
        $points = $site = 0;
        $byPage = [];
        foreach (Db::all('SELECT DISTINCT page_id, code FROM seo_audit_issues WHERE audit_id = ?', [$id]) as ['page_id' => $page, 'code' => $code]) {
            $loss = Problems::POINTS[Problems::severity($code)];
            if ($page === null) {
                $site += $loss;
            } else {
                $byPage[$page] = ($byPage[$page] ?? 0) + ($code === 'page_error' || $code === 'page_missing' ? 100 : $loss);
            }
        }
        $scored = 0;
        $byScore = [];
        foreach ($this->pages as $page) {
            // A file, such as the sample of an e-book, only has to open.
            $isPage = $page['status'] !== null && (($page['status'] < 300 && !$page['is_file']) || ($page['status'] >= 400 && $page['in_sitemap']) || $page['status'] >= 500);
            $score = $isPage ? max(0, 100 - ($byPage[$page['id']] ?? 0)) : null;
            if ($score !== null) {
                $scored++;
                $points += $score;
            }
            $byScore[] = [$page['id'], $id, $page['path'], sha1($page['path']), $page['depth'], $page['inlinks'], $page['content_links'], $score];
        }
        foreach (array_chunk($byScore, 300) as $chunk) {
            Db::exec(
                'INSERT INTO seo_audit_pages (id, audit_id, path, path_hash, depth, inlinks, content_links, score) VALUES ' . implode(', ', array_fill(0, count($chunk), '(?, ?, ?, ?, ?, ?, ?, ?)'))
                . ' ON DUPLICATE KEY UPDATE depth = VALUES(depth), inlinks = VALUES(inlinks), content_links = VALUES(content_links), score = VALUES(score)',
                array_merge(...$chunk),
            );
        }

        $problems = [];
        foreach (Db::all('SELECT code, COUNT(*) AS count, SUM(is_new) AS new FROM seo_audit_issues WHERE audit_id = ? GROUP BY code', [$id]) as $row) {
            $problems[$row['code']] = ['count' => $row['count'], 'new' => (int) $row['new'], 'fixed' => 0];
        }
        foreach ($this->fixed() as $code => $count) {
            $problems[$code] = ['fixed' => $count] + ($problems[$code] ?? ['count' => 0, 'new' => 0]);
        }
        $sum = array_fill_keys(array_keys(Problems::POINTS), 0);
        foreach ($problems as $code => $row) {
            $sum[Problems::severity($code)] += $row['count'];
        }
        Db::update('seo_audits', [
            'score' => $scored === 0 ? null : max(0, (int) round($points / $scored) - $site),
            'indexable' => count(array_filter($this->pages, static fn (array $page): bool => (bool) $page['indexable'])),
            'problems' => $problems,
        ] + $sum, ['id' => $id]);
    }

    /** Problems of the check before that are gone, by code. @return array<string, int> */
    private function fixed(): array
    {
        $before = $this->previous();
        return $before === null ? [] : Db::pairs(
            'SELECT old.code, COUNT(*) FROM (
                SELECT DISTINCT o.code, op.path_hash FROM seo_audit_issues o LEFT JOIN seo_audit_pages op ON op.id = o.page_id WHERE o.audit_id = ?
             ) old
             LEFT JOIN seo_audit_pages p ON p.audit_id = ? AND p.path_hash = old.path_hash
             WHERE (old.path_hash IS NULL OR p.state = \'done\') AND NOT EXISTS (
                SELECT 1 FROM seo_audit_issues i WHERE i.audit_id = ? AND i.code = old.code AND i.page_id <=> p.id
             ) GROUP BY old.code',
            [$before, $this->audit, $this->audit],
        );
    }

    private function previous(): ?int
    {
        return Db::value("SELECT id FROM seo_audits WHERE id < ? AND status = 'finished' ORDER BY id DESC LIMIT 1", [$this->audit]);
    }

    private static function tidy(int $audit): void
    {
        $keep = Db::column('SELECT id FROM seo_audits ORDER BY id DESC LIMIT ' . self::KEEP_DETAILS);
        foreach (['seo_audit_issues', 'seo_audit_images', 'seo_audit_pages'] as $table) {
            Db::exec("DELETE FROM $table WHERE audit_id < ?", [min($keep)]);
        }
        // The lists of links are only needed for the newest check.
        Db::exec("UPDATE seo_audit_pages SET facts = JSON_REMOVE(facts, '$.links', '$.menu') WHERE audit_id < ? AND JSON_EXISTS(facts, '$.links')", [$audit]);
    }
}
