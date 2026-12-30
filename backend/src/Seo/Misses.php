<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Store\Seo\Sitemap;

/** Addresses people and search engines asked for and did not find. Keeps counts, nothing about the visitor. */
final class Misses
{
    /** More addresses than this are not kept, so nobody can fill the table. */
    private const MAX_ROWS = 2000;
    private const MAX_NEW_PER_HOUR = 120;

    /** What scanners look for; no reader ever types these. */
    private const NOISE = '#\.(?:php\d?|aspx?|jsp|cgi|env|git|sql|bak|old|zip|tar|gz|rar|ini|ya?ml|log|sh|exe|map)(?:/|$)|/(?:wp-|wordpress|\.|cgi-bin|phpmyadmin|xmlrpc|vendor/|node_modules|actuator|_next/|_ignition|telescope|solr|owa/|autodiscover)#i';

    public static function record(string $path, ?string $referrer): void
    {
        $path = self::path($path);
        if ($path === null) {
            return;
        }
        $referrer = self::referrer($referrer);
        $known = Db::exec('UPDATE seo_misses SET hits = hits + 1, last_seen_at = NOW(), referrer = COALESCE(?, referrer) WHERE path = ?', [$referrer, $path]);
        if ($known > 0 || !RateLimiter::allow('seo-miss', 'all', self::MAX_NEW_PER_HOUR, 3600) || Db::value('SELECT COUNT(*) FROM seo_misses') >= self::MAX_ROWS) {
            return;
        }
        Db::exec('INSERT INTO seo_misses (path, referrer) VALUES (?, ?) ON DUPLICATE KEY UPDATE hits = hits + 1', [$path, $referrer]);
    }

    /**
     * The page of the shop that was probably meant: the one sharing most words with the address, or a misspelling of it.
     *
     * @param list<string> $paths
     * @return array<string, ?array{path: string, name: string}>
     */
    public static function suggestions(array $paths): array
    {
        $pages = array_merge(...array_values(Sitemap::data()));
        $words = array_map(static fn (array $page): array => self::words($page['path']), $pages);
        $result = [];
        foreach ($paths as $path) {
            [$best, $found] = [0.5, null];
            $wanted = self::words($path);
            $slug = strtolower(substr(basename($path), 0, 200));
            foreach ($wanted === [] ? [] : $pages as $i => $page) {
                $shared = count(array_intersect($wanted, $words[$i]));
                $score = $shared === 0 && count($wanted) > 1 ? 0 : 2 * $shared / (count($wanted) + max(1, count($words[$i])));
                if ($score < 0.9 && abs(strlen($slug) - strlen($end = basename($page['path']))) <= 3) {
                    $score = max($score, 1 - levenshtein($slug, substr($end, 0, 200)) / max(4, strlen($slug)) * 1.5);
                }
                if ($score > $best) {
                    [$best, $found] = [$score, ['path' => $page['path'], 'name' => $page['name']]];
                }
            }
            $result[$path] = $found;
        }
        return $result;
    }

    /** Null for anything that is not an address a person could have followed. */
    private static function path(string $path): ?string
    {
        $path = '/' . trim((string) parse_url($path, PHP_URL_PATH), '/');
        $decoded = rawurldecode($path);
        $isReadable = mb_check_encoding($decoded, 'UTF-8') && !preg_match('/[\x00-\x1F\x7F<>"\'\\\\{}|^`]|%25|\.\./u', $decoded);
        return $isReadable && mb_strlen($decoded) <= 200 && !preg_match(self::NOISE, $decoded) ? $decoded : null;
    }

    /** The page with the link, without its query, which may hold personal data. */
    private static function referrer(?string $url): ?string
    {
        $url = strtok($url ?? '', '?#');
        return $url !== false && preg_match('#^https?://[a-z0-9.:-]+(/[^\s<>"\\\\]*)?$#i', $url) === 1 && strlen($url) <= 255 ? $url : null;
    }

    /** @return list<string> */
    private static function words(string $path): array
    {
        preg_match_all('/[\p{L}\p{N}]+/u', mb_strtolower(basename(rawurldecode($path))), $m);
        return array_values(array_unique(array_filter($m[0], static fn (string $word): bool => mb_strlen($word) > 1 && !in_array($word, ['and', 'the', 'for', 'of', 'by', 'in', 'html', 'index'], true))));
    }
}
