<?php
declare(strict_types=1);

namespace Gimt\Clarity;

use Gimt\Core\Db;

/** What is kept of every period, how rows are added up, and the form in which they leave the server. */
final class Numbers
{
    /** Kinds of trouble: a column with the count and one ending in "_share" with the percentage of the sessions. */
    public const TROUBLE = ['rage', 'dead', 'quick_back', 'excessive_scroll', 'script_error', 'click_error'];
    /** What can be added up, besides the counts of trouble. Visitors cannot: the same person may be in both rows. */
    private const COUNTS = ['sessions', 'bot_sessions'];
    /** What has to be weighted by the sessions, besides the shares of trouble. */
    private const AVERAGES = ['pages_per_session', 'scroll'];
    private const TIMES = ['total_time', 'active_time'];

    /** Every column of clarity_numbers with a number. @return list<string> */
    public static function columns(): array
    {
        return [...self::COUNTS, 'visitors', ...self::AVERAGES, ...self::TIMES, ...self::TROUBLE, ...self::shares()];
    }

    /** SQL that adds up rows "n" of clarity_numbers with their periods "p"; shape() reads the result. */
    public static function sums(): string
    {
        $sum = static fn (string $column): string => "SUM(n.$column) AS $column";
        $weight = static fn (string $column): string => "NULLIF(SUM(IF(n.$column IS NULL, 0, n.sessions)), 0) AS $column";
        $average = static fn (string $column): string => "SUM(n.$column * n.sessions) / " . $weight($column);
        $time = match (self::timesAreSums()) {
            true => static fn (string $column): string => "SUM(n.$column) / " . $weight($column),
            false => $average,
            null => static fn (string $column): string => "NULL AS $column",
        };
        return implode(', ', [
            ...array_map($sum, [...self::COUNTS, ...self::TROUBLE]),
            ...array_map($average, [...self::AVERAGES, ...self::shares()]),
            ...array_map($time, self::TIMES),
            'AVG(IF(p.days = 1, n.visitors, NULL)) AS visitors',
        ]);
    }

    /** ClarityNumbers in clarity.ts, from a row with sums() */
    public static function shape(array $row): array
    {
        $count = static fn (string $column): ?int => $row[$column] === null ? null : (int) $row[$column];
        $round = static fn (string $column, int $digits): ?float => $row[$column] === null ? null : round((float) $row[$column], $digits);
        $seconds = $round('total_time', 0);
        $active = $round('active_time', 0);
        return [
            'sessions' => (int) $row['sessions'],
            'bot_sessions' => $count('bot_sessions'),
            'pages_per_session' => $round('pages_per_session', 2),
            'scroll' => $round('scroll', 1),
            'seconds' => $seconds,
            'active_seconds' => $active > $seconds ? null : $active,
            'trouble' => array_combine(self::TROUBLE, array_map(static fn (string $kind): array => ['count' => $count($kind), 'share' => $round("{$kind}_share", 2)], self::TROUBLE)),
        ];
    }

    /** ClarityTotals: numbers of all visitors together */
    public static function totals(array $row): array
    {
        return self::shape($row) + ['visitors_per_day' => $row['visitors'] === null ? null : (int) round((float) $row['visitors'])];
    }

    /**
     * One row out of several, for a page that Clarity lists under more than one address.
     *
     * @param list<array<string, int|float|null>> $rows with columns()
     * @param bool|null $timesAreSums from timesAreSums()
     */
    public static function merge(array $rows, ?bool $timesAreSums): array
    {
        if (count($rows) === 1) {
            return $rows[0];
        }
        $sum = static fn (string $column, bool $isWeighted): float => array_sum(array_map(static fn (array $row): float => (float) $row[$column] * ($isWeighted ? $row['sessions'] : 1), $rows));
        $merged = ['visitors' => null];
        foreach (array_diff(self::columns(), ['visitors']) as $column) {
            $known = array_filter($rows, static fn (array $row): bool => $row[$column] !== null);
            $isSum = in_array($column, self::TIMES, true) ? $timesAreSums : in_array($column, [...self::COUNTS, ...self::TROUBLE], true);
            $sessions = array_sum(array_column($known, 'sessions'));
            $merged[$column] = match (true) {
                $known === [] || $isSum === null || (!$isSum && $sessions == 0) => null,
                $isSum => $sum($column, false),
                default => round($sum($column, true) / $sessions, 2),
            };
        }
        return $merged;
    }

    /**
     * Microsoft does not say whether the times are the sum over all sessions or the average of one, and other sources
     * disagree. The stored numbers show it: the total either equals the devices added up, or lies between them.
     *
     * @return bool|null null until there was a period with two kinds of devices
     */
    public static function timesAreSums(): ?bool
    {
        $isSum = Db::value(
            "SELECT SUM(ABS(t.total_time - d.added)) < SUM(ABS(t.total_time - d.averaged))
             FROM (SELECT n.period_id, SUM(n.total_time) AS added, SUM(n.total_time * n.sessions) / SUM(n.sessions) AS averaged
                   FROM clarity_periods p JOIN clarity_numbers n ON n.period_id = p.id AND n.part = 'device' -- without the periods it would read every page of every day
                   WHERE n.total_time > 0 AND n.sessions > 0 GROUP BY n.period_id HAVING COUNT(*) > 1) d
             JOIN clarity_numbers t ON t.period_id = d.period_id AND t.part = 'total' AND t.total_time > 0",
        );
        return $isSum === null ? null : (bool) $isSum;
    }

    /** @return list<string> */
    private static function shares(): array
    {
        return array_map(static fn (string $kind): string => "{$kind}_share", self::TROUBLE);
    }
}
