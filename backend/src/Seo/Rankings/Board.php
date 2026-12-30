<?php
declare(strict_types=1);

namespace Gimt\Seo\Rankings;

use DateTimeImmutable;
use Gimt\Core\Db;
use Gimt\Support\Format;

/**
 * The followed words with their places. Places jump from day to day, and rare words are not shown every day, so a place is
 * always the average of seven finished days, weighted by impressions. "ago" counts days back from the last finished one.
 */
final class Board
{
    public const LIMIT = 200;
    public const TOPS = [3, 10, 20, 100];
    private const WEEK = 7;
    private const MONTH = 28;
    private const HISTORY = 30;
    private const NEAR = [3.5, 20.5];

    /** The last finished day with numbers; null = nothing fetched yet. */
    public static function until(): ?string
    {
        return Db::value('SELECT MAX(day) FROM seo_search_days WHERE is_final = 1');
    }

    /** From such a place a better text can bring a word onto the first page, or further up on it. */
    public static function isNear(?float $position): bool
    {
        return $position !== null && $position >= self::NEAR[0] && $position < self::NEAR[1];
    }

    /** @return list<array> SeoKeyword[], in the order they were added */
    public static function words(): array
    {
        $until = self::until();
        $days = self::days($until, self::MONTH + self::WEEK);
        $best = $until === null ? [] : array_column(Db::all(
            'SELECT d.keyword_id, MIN(d.day) AS day, d.position FROM seo_keyword_days d
             JOIN (SELECT keyword_id, MIN(position) AS position FROM seo_keyword_days WHERE day <= ? GROUP BY keyword_id) b ON b.keyword_id = d.keyword_id AND b.position = d.position
             WHERE d.day <= ? GROUP BY d.keyword_id, d.position',
            [$until, $until],
        ), null, 'keyword_id');
        return array_map(static function (array $word) use ($days, $best): array {
            $own = $days[$word['id']] ?? [];
            $now = self::week($own, 0);
            $before = self::week($own, self::WEEK);
            $month = array_filter($own, static fn (int $ago): bool => $ago < self::MONTH, ARRAY_FILTER_USE_KEY);
            [$clicks, $impressions] = [array_sum(array_column($month, 'clicks')), array_sum(array_column($month, 'impressions'))];
            return [
                'id' => $word['id'],
                'phrase' => $word['phrase'],
                'tag' => $word['tag'],
                'wanted_page' => $word['page'],
                'is_waiting' => $word['filled_until'] === null,
                'position' => $now['position'] ?? null,
                'change_7d' => self::change($now, $before),
                'change_28d' => self::change($now, self::week($own, self::MONTH)),
                'best' => isset($best[$word['id']]) ? ['position' => round((float) $best[$word['id']]['position'], 1), 'day' => $best[$word['id']]['day']] : null,
                'clicks' => $clicks,
                'impressions' => $impressions,
                'ctr' => $impressions === 0 ? 0.0 : round(100 * $clicks / $impressions, 2),
                'page' => $now['page'] ?? null,
                'page_before' => $before['page'] ?? null,
                'warning' => self::warning($word['page'], $now['page'] ?? null, $before['page'] ?? null),
                'history' => array_map(static fn (int $ago): ?float => isset($own[$ago]) ? round((float) $own[$ago]['position'], 1) : null, range(self::HISTORY - 1, 0)),
                'created_at' => Format::iso($word['created_at']),
            ];
        }, Db::all('SELECT * FROM seo_keywords ORDER BY id'));
    }

    /**
     * How many words are how far up, for the last finished week, the week before, four weeks before, and day by day.
     *
     * @return array{totals: array, week_before: ?array, month_before: ?array, series: list<array>}
     */
    public static function summary(int $length): array
    {
        $until = self::until();
        $words = $until === null ? [] : Db::all('SELECT id, DATEDIFF(?, DATE(created_at)) + ? AS known FROM seo_keywords WHERE filled_until IS NOT NULL', [$until, Sync::DAYS_BACK]);
        $days = $words === [] ? [] : self::days($until, max($length, self::MONTH + 1) + self::WEEK);
        $first = $until === null ? 0 : (int) Db::value('SELECT DATEDIFF(?, MIN(day)) FROM seo_search_days', [$until]);
        $at = static fn (int $ago): ?array => $ago > $first ? null : self::totals($words, $days, $ago);
        $series = [];
        for ($ago = min($length - 1, $first); $words !== [] && $ago >= 0; $ago--) {
            $series[] = ['day' => (new DateTimeImmutable($until))->modify("-$ago days")->format('Y-m-d')] + $at($ago);
        }
        return ['totals' => self::totals($words, $days, 0), 'week_before' => $at(self::WEEK), 'month_before' => $at(self::MONTH), 'series' => $series];
    }

    /**
     * Visibility: place 1 counts 100 %, every place below 5 % less, place 21 and worse nothing; the average over all words.
     *
     * @param list<array{id: int, known: int}> $words known = days back to which a word was fetched
     */
    private static function totals(array $words, array $days, int $ago): array
    {
        $known = array_filter($words, static fn (array $word): bool => $word['known'] >= $ago);
        $places = array_filter(array_map(static fn (array $word): ?float => self::week($days[$word['id']] ?? [], $ago)['position'] ?? null, $known), static fn (?float $place): bool => $place !== null);
        $totals = ['words' => count($known)];
        foreach (self::TOPS as $top) {
            $totals["top$top"] = count(array_filter($places, static fn (float $place): bool => $place < $top + 0.5));
        }
        return $totals + [
            'not_found' => count($known) - count($places),
            'average' => $places === [] ? null : round(array_sum($places) / count($places), 1),
            'visibility' => $known === [] ? null : round(array_sum(array_map(static fn (float $place): float => max(0, 5 * (21 - $place)), $places)) / count($known), 1),
        ];
    }

    /** @return array<int, array<int, array>> word => days ago => row, for the $length days before and including $until */
    private static function days(?string $until, int $length): array
    {
        $days = [];
        foreach ($until === null ? [] : Db::each('SELECT keyword_id, DATEDIFF(?, day) AS ago, clicks, impressions, position, page FROM seo_keyword_days WHERE day <= ? AND day > ? - INTERVAL ? DAY', [$until, $until, $until, $length]) as $row) {
            $days[$row['keyword_id']][$row['ago']] = $row;
        }
        return $days;
    }

    /** @return array{position: float, page: string}|null the seven days that end $ago days back; null = never shown in them */
    private static function week(array $days, int $ago): ?array
    {
        $shown = $sum = 0;
        $pages = [];
        for ($day = $ago; $day < $ago + self::WEEK; $day++) {
            if (isset($days[$day])) {
                $shown += $days[$day]['impressions'];
                $sum += $days[$day]['impressions'] * $days[$day]['position'];
                $pages[$days[$day]['page']] = ($pages[$days[$day]['page']] ?? 0) + $days[$day]['impressions'];
            }
        }
        arsort($pages);
        return $shown === 0 ? null : ['position' => round($sum / $shown, 1), 'page' => (string) array_key_first($pages)];
    }

    /** Places won; negative = lost. */
    private static function change(?array $now, ?array $before): ?float
    {
        return $now === null || $before === null ? null : round($before['position'] - $now['position'], 1);
    }

    /** @return 'other_page'|'page_changed'|null */
    private static function warning(?string $wanted, ?string $page, ?string $before): ?string
    {
        return match (true) {
            $page === null || $page === '' => null,
            $wanted !== null => $page === $wanted ? null : 'other_page',
            default => $before === null || $before === '' || $before === $page ? null : 'page_changed',
        };
    }
}
