<?php
declare(strict_types=1);

namespace Gimt\Support\Search;

use Gimt\Core\Config;

final class Search
{
    /** The engine chosen by SEARCH_DRIVER. */
    public static function driver(): SearchDriver
    {
        return Config::str('search.driver') === 'meilisearch' ? new MeiliSearch() : new MysqlSearch();
    }

    public static function query(string $query, int $limit = 1000): SearchResult
    {
        $query = trim(mb_substr(preg_replace('/\s+/u', ' ', $query), 0, 120));
        return $query === '' ? new SearchResult([]) : self::driver()->search($query, $limit);
    }
}
