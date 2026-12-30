<?php
declare(strict_types=1);

namespace Gimt\Seo\Rankings;

use DateTimeImmutable;
use DateTimeZone;
use Gimt\Core\Db;
use Gimt\Seo\Google\Google;
use Gimt\Seo\Google\SearchConsole;
use Gimt\Seo\Job;

/**
 * Fetches the daily numbers of the followed words from Search Console and keeps them. Every word knows up to which day it
 * is stored, so the work can stop anywhere and go on later; a new word is filled from 90 days back. Days that Google may
 * still change are stored too and fetched again.
 */
final class Sync
{
    public const DAYS_BACK = 90;
    /** Days until numbers are usually final, for answers that do not say it. */
    private const DELAY = 3;
    /** Words in one request. Google takes a filter of at most 4096 characters. */
    private const WORDS = 40;
    private const MAX_FILTER = 4000;
    private const ROWS = 25_000;
    private const MAX_PAGES = 4;

    public static function step(Job $job): bool
    {
        $console = SearchConsole::connected();
        if ($console === null || $job->isPaused()) {
            return false;
        }
        if ($job->isDue()) {
            self::days($console, $job);
            return true;
        }
        ['final' => $final, 'latest' => $latest] = $job->state() + ['final' => null, 'latest' => null];
        $words = $final === null ? [] : self::waiting($final);
        if ($words === []) {
            return false;
        }
        self::words($console, $words, $final, $latest);
        return true;
    }

    /** The totals of every day since the last finished one. They also tell which days are finished. */
    private static function days(SearchConsole $console, Job $job): void
    {
        $today = new DateTimeImmutable('now', new DateTimeZone('America/Los_Angeles'));
        $site = Google::account()['site'];
        $state = $job->state();
        if (($state['site'] ?? $site) !== $site) { // the numbers of the last months are fetched again
            if (self::host($state['site']) !== self::host($site)) {
                Db::exec('DELETE FROM seo_keyword_days');
            }
            $state = [];
            Db::exec('DELETE FROM seo_search_days');
            Db::exec('UPDATE seo_keywords SET filled_until = NULL');
        }
        $known = Db::value('SELECT MAX(day) FROM seo_search_days WHERE is_final = 1');
        $from = $known === null ? $today->modify('-' . self::DAYS_BACK . ' days')->format('Y-m-d') : self::add($known, 1);
        ['rows' => $rows, 'first_open' => $open] = $console->days(['startDate' => $from, 'endDate' => max($from, $today->format('Y-m-d')), 'dimensions' => ['date'], 'type' => 'web', 'dataState' => 'all']);
        if ($rows === []) {
            $job->finish('+12 hours', ['site' => $site] + $state);
            return;
        }
        $rows = array_column(array_map(static fn (array $row): array => ['day' => $row['keys'][0]] + $row, $rows), null, 'day');
        $latest = max(array_keys($rows));
        $final = min($latest, $open === null ? $today->modify('-' . self::DELAY . ' days')->format('Y-m-d') : self::add($open, -1));
        for ($day = $from; $day <= $latest; $day = self::add($day, 1)) { // Google leaves out days without impressions
            Db::exec(
                'INSERT INTO seo_search_days (day, clicks, impressions, position, is_final) VALUES (?, ?, ?, ?, ?)
                 ON DUPLICATE KEY UPDATE clicks = VALUES(clicks), impressions = VALUES(impressions), position = VALUES(position), is_final = VALUES(is_final)',
                [$day, $rows[$day]['clicks'] ?? 0, $rows[$day]['impressions'] ?? 0, isset($rows[$day]['position']) ? round($rows[$day]['position'], 2) : null, $day <= $final],
            );
        }
        $job->finish('+12 hours', ['site' => $site, 'final' => $final >= $from ? $final : $known, 'latest' => $latest]);
    }

    /** "sc-domain:gimt.store" and "https://www.gimt.store/" are the same website. */
    private static function host(string $site): string
    {
        return preg_replace('~^(?:sc-domain:|https?://(?:www\.)?)|/.*$~', '', $site);
    }

    /** The next words that miss finished days, all with the same first day. @return list<array{id: int, phrase: string, filled_until: ?string}> */
    private static function waiting(string $final): array
    {
        $rows = Db::all('SELECT id, phrase, filled_until FROM seo_keywords WHERE filled_until IS NULL OR filled_until < ? ORDER BY filled_until IS NOT NULL, filled_until, id LIMIT ' . self::WORDS, [$final]);
        $length = 0;
        return array_values(array_filter($rows, static function (array $row) use ($rows, &$length): bool {
            $length += mb_strlen(preg_quote($row['phrase'])) + 1;
            return $row['filled_until'] === $rows[0]['filled_until'] && $length <= self::MAX_FILTER;
        }));
    }

    private static function words(SearchConsole $console, array $words, string $final, string $latest): void
    {
        $from = $words[0]['filled_until'] === null ? self::add($final, 1 - self::DAYS_BACK) : self::add($words[0]['filled_until'], 1);
        // Google's patterns (RE2) take a backslash before every sign that is no letter, as preg_quote() writes it.
        $filter = '^(?:' . implode('|', array_map(static fn (array $word): string => preg_quote($word['phrase']), $words)) . ')$';
        $query = ['startDate' => $from, 'endDate' => $latest, 'type' => 'web', 'dataState' => 'all', 'dimensionFilterGroups' => [['filters' => [['dimension' => 'query', 'operator' => 'includingRegex', 'expression' => $filter]]]]];
        $ids = array_column($words, 'id', 'phrase');

        // Without the page the numbers are the same as in Search Console; the second question only tells which page it was.
        $days = [];
        foreach (self::rows($console, ['dimensions' => ['date', 'query']] + $query) as $row) {
            [$day, $phrase] = $row['keys'];
            if (isset($ids[$phrase])) {
                $days["$ids[$phrase]|$day"] = ['keyword_id' => $ids[$phrase], 'day' => $day, 'clicks' => $row['clicks'], 'impressions' => $row['impressions'], 'position' => round($row['position'] ?? 0, 2), 'page' => ''];
            }
        }
        $most = [];
        foreach (self::rows($console, ['dimensions' => ['date', 'query', 'page']] + $query) as $row) {
            [$day, $phrase, $url] = $row['keys'];
            $key = ($ids[$phrase] ?? '') . "|$day";
            if (isset($days[$key]) && $row['impressions'] > ($most[$key] ?? 0)) {
                $most[$key] = $row['impressions'];
                $days[$key]['page'] = mb_substr((string) parse_url($url, PHP_URL_PATH) ?: '/', 0, 255);
            }
        }
        Db::tx(static function () use ($ids, $days, $from, $final): void {
            // Somebody may have removed a word meanwhile.
            $ids = Db::column('SELECT id FROM seo_keywords WHERE id IN (' . Db::in($ids) . ') FOR UPDATE', array_values($ids));
            $days = array_filter($days, static fn (array $row): bool => in_array($row['keyword_id'], $ids, true));
            Db::exec('DELETE FROM seo_keyword_days WHERE keyword_id IN (' . Db::in($ids) . ') AND day >= ?', [...$ids, $from]);
            Db::insertMany('seo_keyword_days', array_values($days));
            Db::exec('UPDATE seo_keywords SET filled_until = ? WHERE id IN (' . Db::in($ids) . ')', [$final, ...$ids]);
        });
    }

    private static function rows(SearchConsole $console, array $query): array
    {
        $rows = [];
        for ($page = 0; $page < self::MAX_PAGES; $page++) {
            $found = $console->query($query + ['rowLimit' => self::ROWS, 'startRow' => $page * self::ROWS]);
            array_push($rows, ...$found);
            if (count($found) < self::ROWS) {
                break;
            }
        }
        return $rows;
    }

    private static function add(string $day, int $days): string
    {
        return (new DateTimeImmutable($day))->modify("$days days")->format('Y-m-d');
    }
}
