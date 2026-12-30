<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use Gimt\Support\Money;

/** From sums of the database to TrafficNumbers in analytics.ts. */
final class Numbers
{
    public const NONE = ['visitors' => 0, 'sessions' => 0, 'views' => 0, 'bounces' => 0, 'returning_visits' => 0, 'seconds' => 0, 'conversions' => 0, 'orders' => 0, 'revenue' => 0];
    /** ReportMetric */
    public const METRICS = ['visitors', 'sessions', 'views', 'views_per_session', 'bounce_rate', 'seconds', 'returning_rate', 'orders', 'revenue', 'conversion_rate'];

    /** The sums of a row as whole numbers (the database sends some as text), 0 for what is missing. @return array<string, int> */
    public static function of(?array $row): array
    {
        return array_map(intval(...), array_intersect_key($row ?? [], self::NONE)) + self::NONE;
    }

    /**
     * @param array $row with the names of NONE
     * @param bool $knowsReturning while nobody is recognised, "0%" would be a claim nobody can make
     */
    public static function shape(array $row, bool $knowsReturning): array
    {
        $sum = self::of($row);
        ['sessions' => $sessions, 'returning_visits' => $returning] = $sum;
        return [
            'visitors' => $sum['visitors'],
            'sessions' => $sessions,
            'views' => $sum['views'],
            'views_per_session' => self::average($sum['views'], $sessions, 2),
            'bounce_rate' => self::percent($sum['bounces'], $sessions),
            'seconds' => self::average($sum['seconds'], $sessions, 0),
            'returning_rate' => $knowsReturning ? self::percent($returning, $sessions) : null,
            'orders' => $sum['orders'],
            'revenue' => Money::rupees($sum['revenue']),
            'conversion_rate' => self::percent($sum['conversions'], $sessions, 2),
        ];
    }

    /** Two rows of sums added up; for visitors that is right only when they cannot be the same people. */
    public static function add(array $a, array $b): array
    {
        [$a, $b] = [self::of($a), self::of($b)];
        return array_map(static fn (string $name): int => $a[$name] + $b[$name], array_combine(array_keys($a), array_keys($a)));
    }

    public static function percent(int|float $part, int|float $whole, int $decimals = 1): ?float
    {
        return $whole == 0 ? null : round(100 * $part / $whole, $decimals);
    }

    /** Percent more or less than before; null when there was nothing before. */
    public static function change(int|float $now, int|float $before): ?float
    {
        return self::percent($now - $before, $before);
    }

    public static function average(int|float $sum, int $count, int $decimals): ?float
    {
        return $count === 0 ? null : round($sum / $count, $decimals);
    }
}
