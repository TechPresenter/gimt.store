<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use Gimt\Core\Db;

/** AnalyticsOverview in analytics.ts */
final class Overview
{
    private const ROWS = 8;

    public static function all(Traffic $traffic): array
    {
        [$now, $before] = $traffic->totals();
        $lists = [
            'channels' => $traffic->top('channel', self::ROWS + 1),
            'sources' => $traffic->top('source', self::ROWS),
            'pages' => $traffic->top('page', self::ROWS),
            'countries' => $traffic->top('country', self::ROWS),
            'regions' => $traffic->top('region', self::ROWS),
            'devices' => $traffic->top('device', self::ROWS),
            'browsers' => $traffic->top('browser', self::ROWS),
        ];
        return [
            'range' => $traffic->period->toArray(),
            'previous' => $traffic->period->previous(),
            'totals' => $traffic->numbers($now),
            'before' => $traffic->numbers($before),
            'series' => $traffic->series(),
        ] + $lists + [
            'hours' => self::hours($traffic),
            'insights' => (new Insights($traffic, $now, $before))->all($lists['channels'], $lists['devices']),
        ];
    }

    /** @return list<list<int>> visits by weekday, Monday first, and hour */
    private static function hours(Traffic $traffic): array
    {
        [$visits, $params] = $traffic->visits(withBefore: false);
        $hours = array_fill(0, 7, array_fill(0, 24, 0));
        foreach (Db::all("SELECT WEEKDAY(s.day) AS weekday, HOUR(s.started_at) AS hour, COUNT(*) AS sessions FROM ($visits) s GROUP BY weekday, hour", $params) as $row) {
            $hours[$row['weekday']][$row['hour']] = $row['sessions'];
        }
        return $hours;
    }
}
