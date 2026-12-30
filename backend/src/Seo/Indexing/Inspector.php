<?php
declare(strict_types=1);

namespace Gimt\Seo\Indexing;

use DateTimeImmutable;
use DateTimeZone;
use Gimt\Core\Db;
use Gimt\Seo\Google\GoogleException;
use Gimt\Seo\Google\SearchConsole;
use Gimt\Seo\Job;
use Gimt\Seo\SeoSettings;
use Gimt\Seo\Tables;
use Gimt\Store\Seo\Sitemap;

/**
 * Asks Google page by page whether it is in the index: new pages first, then changed ones, then the oldest results.
 * Google allows 2,000 of these questions a day for a website; the owner decides how many the shop asks by itself.
 */
final class Inspector
{
    public const MAX_PER_DAY = 1500;
    /** What is left of Google's limit is for questions of the staff. */
    public const BY_HAND_PER_DAY = 400;
    /** Google needs some days to visit a changed page. */
    private const CHANGED_AFTER_DAYS = 3;
    private const AGAIN_AFTER_HOURS = 20;

    public static function step(Job $job): bool
    {
        $settings = SeoSettings::get('indexing');
        $console = SearchConsole::connected();
        if ($console === null || !$settings['is_on'] || $job->isPaused()) {
            return false;
        }
        if ($job->isDue()) {
            self::readSitemap();
            $job->finish('+1 hour');
            return true;
        }
        $page = self::checkedToday() < $settings['per_day'] ? self::next() : null;
        if ($page === null) {
            return false;
        }
        try {
            self::check($console, $page);
        } catch (GoogleException $e) {
            if (!$e->isLimit) {
                // The page goes to the end of the line: Google may have trouble with this one only.
                $e->status < 500 || Db::update('seo_index_pages', ['checked_at' => date('Y-m-d H:i:s')], ['id' => $page['id']]);
                throw $e;
            }
            $job->pause(self::day()->modify('+1 day')->format(DATE_ATOM), 'Google allows no more checks today. The next ones follow tomorrow.');
            return false;
        }
        return true;
    }

    /** @throws GoogleException */
    public static function check(SearchConsole $console, array $page): void
    {
        try {
            $result = $console->inspect($console->pageUrl($page['path']));
        } catch (GoogleException $e) {
            if ($e->status !== 400) {
                throw $e;
            }
            // Google refuses this address only, so the others are not kept waiting.
            Db::update('seo_index_pages', ['state' => 'refused', 'coverage' => mb_substr($e->getMessage(), 0, 190), 'checked_at' => date('Y-m-d H:i:s')], ['id' => $page['id']]);
            return;
        }
        self::remember($page['path'], $result);
        self::countDay();
    }

    /** Keeps an answer of Google when the page is on the list. */
    public static function remember(string $path, array $result): void
    {
        if (!Tables::has('seo_index_pages')) {
            return;
        }
        $cut = static fn (?string $text, int $length): ?string => $text === null ? null : mb_substr($text, 0, $length);
        Db::update('seo_index_pages', [
            'state' => States::of($result, $path),
            'verdict' => $cut($result['verdict'], 30),
            'coverage' => $cut($result['coverage'], 190),
            'robots' => $cut($result['robots'], 40),
            'indexing' => $cut($result['indexing'], 40),
            'fetched' => $cut($result['fetch'], 40),
            'crawled_at' => $result['crawled_at'] === null ? null : self::local($result['crawled_at']),
            'google_canonical' => $cut($result['google_canonical'], 500),
            'own_canonical' => $cut($result['own_canonical'], 500),
            'link' => $cut($result['link'], 500),
            'checked_at' => date('Y-m-d H:i:s'),
        ], ['path' => $path]);
    }

    /** Pages asked about since Google's day began. */
    public static function checkedToday(): int
    {
        return Db::value('SELECT COUNT(*) FROM seo_index_pages WHERE checked_at >= ?', [self::day()->setTimezone(new DateTimeZone('Asia/Kolkata'))]);
    }

    /** The list follows the sitemap: new pages join, removed ones leave. */
    public static function readSitemap(): void
    {
        $pages = [];
        foreach (Sitemap::data() as $kind => $rows) {
            foreach ($rows as $row) {
                if (mb_strlen($row['path']) <= 255) {
                    $pages[$row['path']] = ['path' => $row['path'], 'name' => mb_substr($row['name'], 0, 255), 'kind' => $kind, 'changed_at' => $row['updated_at'] === null ? null : self::local($row['updated_at'])];
                }
            }
        }
        $known = array_column(Db::all('SELECT path, name, kind, changed_at FROM seo_index_pages'), null, 'path');
        $changed = array_values(array_filter($pages, static fn (array $page): bool => ($known[$page['path']] ?? null) !== $page));
        $gone = array_map('strval', array_keys(array_diff_key($known, $pages)));
        Db::tx(static function () use ($changed, $gone): void {
            foreach (array_chunk($changed, 300) as $chunk) {
                Db::exec(
                    'INSERT INTO seo_index_pages (path, name, kind, changed_at) VALUES ' . implode(', ', array_fill(0, count($chunk), '(?, ?, ?, ?)')) . ' ON DUPLICATE KEY UPDATE name = VALUES(name), kind = VALUES(kind), changed_at = VALUES(changed_at)',
                    array_merge(...array_map('array_values', $chunk)),
                );
            }
            foreach (array_chunk($gone, 500) as $chunk) {
                Db::delete('seo_index_pages', ['path' => $chunk]);
            }
        });
        self::countDay();
    }

    private static function next(): ?array
    {
        return Db::one(
            'SELECT id, path FROM seo_index_pages WHERE checked_at IS NULL OR checked_at < NOW() - INTERVAL ? HOUR
             ORDER BY checked_at IS NOT NULL, COALESCE(changed_at > checked_at AND checked_at < NOW() - INTERVAL ? DAY, 0) DESC, checked_at, id LIMIT 1',
            [self::AGAIN_AFTER_HOURS, self::CHANGED_AFTER_DAYS],
        );
    }

    /** Today's row of the history. */
    private static function countDay(): void
    {
        Db::exec("REPLACE INTO seo_index_days (day, pages, checked, indexed) SELECT CURDATE(), COUNT(*), COALESCE(SUM(checked_at IS NOT NULL), 0), COALESCE(SUM(state = 'indexed'), 0) FROM seo_index_pages");
    }

    /** Google counts its limits by Pacific Time. */
    private static function day(): DateTimeImmutable
    {
        return new DateTimeImmutable('today', new DateTimeZone('America/Los_Angeles'));
    }

    private static function local(string $time): string
    {
        return (new DateTimeImmutable($time))->setTimezone(new DateTimeZone('Asia/Kolkata'))->format('Y-m-d H:i:s');
    }
}
