<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use Gimt\Core\Db;

/** AnalyticsBehaviour in analytics.ts: what visitors do on the pages and which way they take. */
final class Behaviour
{
    private const CLICKS = 30;
    private const DEPTHS = [25, 50, 75, 100];
    /** Lower ends of the classes after the first one => names of all classes. */
    private const DURATIONS = ['11, 31, 61, 181, 601', ['0–10 s', '11–30 s', '31–60 s', '1–3 min', '3–10 min', 'more than 10 min']];
    private const PAGES = ['2, 3, 4, 7', ['1 page', '2 pages', '3 pages', '4–6 pages', '7 and more']];

    public static function all(Traffic $traffic): array
    {
        $scroll = self::scroll($traffic);
        [$now, $before] = self::totals($traffic, $scroll);
        [$durations, $depths] = self::classes($traffic);
        return [
            'totals' => $now,
            'before' => $before,
            'scroll' => self::kinds($scroll[1] ?? []),
            'trouble' => Clicks::rows($traffic, 'c.rage + c.dead', self::CLICKS),
            'clicks' => Clicks::rows($traffic, 'c.clicks', self::CLICKS),
            'clicks_of_everyone' => Clicks::areOfEveryone($traffic),
            'paths' => self::paths($traffic),
            'durations' => $durations,
            'depths' => $depths,
        ];
    }

    /** @return array{array, array} of the period and of the one before */
    private static function totals(Traffic $traffic, array $scroll): array
    {
        [$visits, $params] = $traffic->visits();
        $clicks = Clicks::totals($traffic);
        $sums = $traffic->totals();
        $searches = Db::pairs("SELECT s.is_now, COUNT(*) FROM ($visits) s JOIN visit_events e ON e.session_id = s.id AND e.name = 'search' GROUP BY s.is_now", $params);
        return array_map(static fn (int $isNow): array => $clicks[1 - $isNow] + [
            'scroll' => Numbers::average(array_sum(array_column($scroll[$isNow] ?? [], 'scroll')), array_sum(array_column($scroll[$isNow] ?? [], 'views')), 0),
            'seconds' => $traffic->numbers($sums[1 - $isNow])['seconds'],
            'searches' => $searches[$isNow] ?? 0,
        ], [1, 0]);
    }

    /** @return array<int, list<array>> 1 = the period, 0 = the one before => a row for every kind of page, opened most first */
    private static function scroll(Traffic $traffic): array
    {
        [$visits, $params] = $traffic->visits();
        $reached = implode(', ', array_map(static fn (int $depth): string => "SUM(t.scroll >= $depth) AS d$depth", self::DEPTHS));
        $rows = [];
        foreach (Db::all("SELECT s.is_now, t.kind, COUNT(*) AS views, SUM(t.scroll) AS scroll, $reached FROM ($visits) s JOIN visit_views t ON t.session_id = s.id GROUP BY s.is_now, t.kind ORDER BY views DESC, t.kind", $params) as $row) {
            $rows[$row['is_now']][] = $row;
        }
        return $rows;
    }

    /** How far down people see, by kind of page. */
    private static function kinds(array $rows): array
    {
        return array_map(static fn (array $row): array => [
            'kind' => $row['kind'],
            'label' => Dimension::KINDS[$row['kind']],
            'views' => $row['views'],
            'reached' => array_map(static fn (int $depth): float => Numbers::percent((int) $row["d$depth"], $row['views']), self::DEPTHS),
            'average' => Numbers::average((int) $row['scroll'], $row['views'], 0),
        ], $rows);
    }

    /** From one kind of page to the next; share = part of all steps from there. */
    private static function paths(Traffic $traffic): array
    {
        [$visits, $params] = $traffic->visits(withBefore: false);
        $rows = Db::all(
            "SELECT w.kind, w.next, COUNT(*) AS count, SUM(COUNT(*)) OVER (PARTITION BY w.kind) AS steps
             FROM (SELECT t.kind, COALESCE(LEAD(t.kind) OVER (PARTITION BY t.session_id ORDER BY t.id), '') AS next FROM ($visits) s JOIN visit_views t ON t.session_id = s.id) w
             GROUP BY w.kind, w.next ORDER BY count DESC, w.kind, w.next",
            $params,
        );
        return array_map(static fn (array $row): array => ['from' => $row['kind'], 'to' => $row['next'], 'count' => $row['count'], 'share' => Numbers::percent($row['count'], (int) $row['steps'])], $rows);
    }

    /** Visits by their time and by their pages. @return array{list<array>, list<array>} */
    private static function classes(Traffic $traffic): array
    {
        [$visits, $params] = $traffic->visits(withBefore: false);
        $rows = Db::all('SELECT INTERVAL(s.seconds, ' . self::DURATIONS[0] . ') AS duration, INTERVAL(s.views, ' . self::PAGES[0] . ") AS depth, COUNT(*) AS sessions FROM ($visits) s GROUP BY duration, depth", $params);
        $all = array_sum(array_column($rows, 'sessions'));
        $list = static fn (string $name, array $labels): array => array_map(static function (int $class, string $label) use ($rows, $name, $all): array {
            $sessions = array_sum(array_column(array_filter($rows, static fn (array $row): bool => $row[$name] === $class), 'sessions'));
            return ['label' => $label, 'sessions' => $sessions, 'share' => Numbers::percent($sessions, $all) ?? 0.0];
        }, array_keys($labels), $labels);
        return [$list('duration', self::DURATIONS[1]), $list('depth', self::PAGES[1])];
    }
}
