<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;

/** What shoppers search for: feeds the admin search report and the popular searches. */
final class SearchLog
{
    private const PER_HOUR = 300;
    /** One visitor cannot push a term into the suggestions with a few reloads. */
    private const POPULAR_FROM = 3;
    /** Seconds until the same address counts again for the same term. */
    private const VISITOR_WAIT = 3600;
    private const SERVER_WAIT = 300;

    /**
     * A visitor counts once per term and hour. Results pages are rendered by the Next.js server; unless it passes on
     * the visitor's address (X-Forwarded-For), all its visitors look like one and share a shorter wait.
     *
     * @param int $results 0 when no product matched every word, which also keeps the term out of the popular searches
     */
    public static function record(Request $request, string $query, int $results): void
    {
        $term = mb_substr(mb_strtolower(trim(preg_replace('/\s+/u', ' ', $query))), 0, 120);
        $isServer = $request->isFromServer();
        if (mb_strlen($term) < 2 || (!$isServer && !RateLimiter::allow('search-log', $request->ip(), self::PER_HOUR, 3600))) {
            return;
        }
        $counts = RateLimiter::allow("search-term-$term", $request->ip(), 1, $isServer ? self::SERVER_WAIT : self::VISITOR_WAIT) ? 1 : 0;
        Db::exec(
            'INSERT INTO search_queries (term, hits, last_results, last_searched_at) VALUES (?, 1, ?, NOW())
             ON DUPLICATE KEY UPDATE hits = hits + ?, last_results = VALUES(last_results), last_searched_at = NOW()',
            [$term, $results, $counts],
        );
    }

    /** @return list<string> searches that found something, most frequent first */
    public static function popular(string $startingWith = '', int $limit = 8): array
    {
        return Db::column(
            'SELECT term FROM search_queries WHERE last_results > 0 AND hits >= ? AND term LIKE ? ORDER BY hits DESC, last_searched_at DESC LIMIT ?',
            [self::POPULAR_FROM, addcslashes(mb_strtolower($startingWith), '%_\\') . '%', $limit],
        );
    }
}
