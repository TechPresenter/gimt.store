<?php
declare(strict_types=1);

namespace Gimt\Analytics\Report;

use Gimt\Core\ApiException;
use Gimt\Core\Db;

/** PageTraffic in analytics.ts: everything about one page. */
final class PageReport
{
    private const NEIGHBOURS = 10;
    private const CLICKS = 50;

    /** @param Traffic $traffic filtered by the page: the visits that opened it */
    public static function all(Traffic $traffic): array
    {
        $path = (string) $traffic->filter->get('path');
        $page = Db::one('SELECT title, kind FROM visit_views WHERE path = ? ORDER BY day DESC, session_id DESC, id DESC LIMIT 1', [$path])
            ?? throw ApiException::notFound('Nobody has opened this page since the counting began.');
        [$now, $before, $scroll] = self::numbers($traffic, $path);
        return [
            'path' => $path,
            'title' => $page['title'],
            'kind' => $page['kind'],
            'totals' => $now,
            'before' => $before,
            'series' => $traffic->series($path),
            'sources' => $traffic->top('source', self::NEIGHBOURS),
            'came_from' => self::neighbours($traffic, $path, 'n.id < t.id ORDER BY n.id DESC'),
            'went_to' => self::neighbours($traffic, $path, 'n.id > t.id ORDER BY n.id'),
            'scroll' => $scroll,
            'clicks' => Clicks::rows($traffic, 'c.clicks + c.rage + c.dead', self::CLICKS),
            'clicks_of_everyone' => Clicks::areOfEveryone($traffic),
            'vitals' => Vitals::ofPage($traffic),
        ];
    }

    /** @return array{array, array, list<float>} PageNumbers of the period and of the one before, and how far people scroll */
    private static function numbers(Traffic $traffic, string $path): array
    {
        [$visits, $params] = $traffic->visits();
        $depths = implode(', ', array_map(static fn (int $n): string => 'SUM(t.scroll >= ' . $n * 10 . ") AS d$n", range(1, 10)));
        $views = array_column(Db::all(
            "SELECT s.is_now, COUNT(*) AS views, COUNT(DISTINCT s.visitor) AS visitors, SUM(t.seconds) AS seconds, SUM(t.scroll) AS scroll, $depths
             FROM ($visits) s JOIN visit_views t ON t.session_id = s.id WHERE t.path = ? GROUP BY s.is_now",
            [...$params, $path],
        ), null, 'is_now');
        $ends = array_column(Db::all(
            "SELECT s.is_now, SUM(s.landing = ?) AS entries, SUM(s.exit_path = ?) AS exits, SUM(s.landing = ? AND s.is_bounce) AS bounces FROM ($visits) s GROUP BY s.is_now",
            [$path, $path, $path, ...$params],
        ), null, 'is_now');
        $shape = static function (int $isNow) use ($views, $ends): array {
            $sum = ($views[$isNow] ?? []) + ($ends[$isNow] ?? []) + ['views' => 0, 'visitors' => 0, 'seconds' => 0, 'scroll' => 0, 'entries' => 0, 'exits' => 0, 'bounces' => 0];
            $count = $sum['views'];
            return [
                'views' => $count,
                'visitors' => $sum['visitors'],
                'entries' => (int) $sum['entries'],
                'exits' => (int) $sum['exits'],
                'exit_rate' => Numbers::percent((int) $sum['exits'], $count),
                'bounce_rate' => Numbers::percent((int) $sum['bounces'], (int) $sum['entries']),
                'seconds' => Numbers::average((int) $sum['seconds'], $count, 0),
                'scroll' => Numbers::average((int) $sum['scroll'], $count, 0),
            ];
        };
        $now = $views[1] ?? ['views' => 0];
        return [$shape(1), $shape(0), array_map(static fn (int $n): float => Numbers::percent((int) ($now["d$n"] ?? 0), $now['views']) ?? 0.0, range(1, 10))];
    }

    /** Pages next to this one in the visits; '' = none. Opening the same page again is not a step. */
    private static function neighbours(Traffic $traffic, string $path, string $which): array
    {
        [$visits, $params] = $traffic->visits(withBefore: false);
        $rows = Db::all(
            "SELECT w.next AS path, COUNT(*) AS count, SUM(COUNT(*)) OVER () AS steps
             FROM (SELECT COALESCE((SELECT n.path FROM visit_views n WHERE n.session_id = t.session_id AND $which LIMIT 1), '') AS next
                   FROM ($visits) s JOIN visit_views t ON t.session_id = s.id WHERE t.path = ?) w
             WHERE w.next <> ? GROUP BY w.next ORDER BY count DESC, w.next LIMIT " . self::NEIGHBOURS,
            [...$params, $path, $path],
        );
        $titles = Dimension::titles(array_column($rows, 'path'));
        return array_map(static fn (array $row): array => ['path' => $row['path'], 'title' => $titles[$row['path']] ?? '', 'count' => $row['count'], 'share' => Numbers::percent($row['count'], (int) $row['steps'])], $rows);
    }
}
