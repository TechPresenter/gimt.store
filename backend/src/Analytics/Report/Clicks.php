<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use Gimt\Core\Db;

/**
 * What people click. Clicks are only added up per day, page and kind of device: they cannot follow the other filters, a
 * chosen page means its own clicks, and a period with a day that is not over is compared with nothing.
 */
final class Clicks
{
    /** Other filters are set: these are the clicks of all visitors. */
    public static function areOfEveryone(Traffic $traffic): bool
    {
        return $traffic->filter->hasOtherThan('device', 'path');
    }

    /** @return array{array{clicks: int, rage: int, dead: int}, array{clicks: int, rage: int, dead: int}} of the period and of the one before */
    public static function totals(Traffic $traffic): array
    {
        [$where, $params] = self::condition($traffic, $traffic->period->previousFrom);
        $sums = array_column(Db::all("SELECT {$traffic->period->isNow('c.day')} AS is_now, SUM(c.clicks) AS clicks, SUM(c.rage) AS rage, SUM(c.dead) AS dead FROM visit_clicks c WHERE $where GROUP BY is_now", $params), null, 'is_now');
        $shape = static fn (array $sum): array => array_map(intval(...), array_diff_key($sum, ['is_now' => 1])) + ['clicks' => 0, 'rage' => 0, 'dead' => 0];
        return [$shape($sums[1] ?? []), $shape($traffic->hasVisitsBefore && $traffic->period->isOver() ? $sums[0] ?? [] : [])];
    }

    /**
     * ClickRow[], highest first.
     *
     * @param string $order SQL of the number that decides, 0 = not in the list
     */
    public static function rows(Traffic $traffic, string $order, int $limit): array
    {
        [$where, $params] = self::condition($traffic, $traffic->period->from);
        $rows = Db::all(
            "SELECT c.path, c.target, SUM(c.clicks) AS clicks, SUM(c.rage) AS rage, SUM(c.dead) AS dead, SUM($order) AS place FROM visit_clicks c WHERE $where
             GROUP BY c.path, c.target HAVING place > 0 ORDER BY place DESC, clicks DESC, c.path, c.target LIMIT $limit",
            $params,
        );
        $titles = Dimension::titles(array_values(array_unique(array_column($rows, 'path'))));
        return array_map(static fn (array $row): array => [
            'path' => $row['path'],
            'title' => $titles[$row['path']] ?? '',
            'target' => $row['target'],
            'clicks' => (int) $row['clicks'],
            'rage' => (int) $row['rage'],
            'dead' => (int) $row['dead'],
        ], $rows);
    }

    /** @return array{string, list<string>} */
    private static function condition(Traffic $traffic, string $from): array
    {
        $equal = array_filter(['c.device' => $traffic->filter->get('device'), 'c.path' => $traffic->filter->get('path')], static fn (?string $value): bool => $value !== null);
        return [implode(' AND ', ['c.day BETWEEN ? AND ?', ...array_map(static fn (string $column): string => "$column = ?", array_keys($equal))]), [$from, $traffic->period->to, ...array_values($equal)]];
    }
}
