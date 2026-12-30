<?php
declare(strict_types=1);

namespace Gimt\Admin\Analytics;

use Gimt\Analytics\Counting;
use Gimt\Analytics\Report\Behaviour;
use Gimt\Analytics\Report\Conversions;
use Gimt\Analytics\Report\Dimension;
use Gimt\Analytics\Report\Filter;
use Gimt\Analytics\Report\Live;
use Gimt\Analytics\Report\Numbers;
use Gimt\Analytics\Report\Overview;
use Gimt\Analytics\Report\PageReport;
use Gimt\Analytics\Report\Period;
use Gimt\Analytics\Report\Table;
use Gimt\Analytics\Report\Traffic;
use Gimt\Analytics\Report\Vitals;
use Gimt\Core\ApiException;
use Gimt\Core\FileCache;
use Gimt\Core\Request;
use Gimt\Core\Response;

/** /admin/analytics: the shop's own visitor statistics. Every report takes ?from=&to= and the filters of analytics.ts. */
final class TrafficController
{
    private const ROWS = 50;
    private const MAX_ROWS = 500;
    private const PARTS = 20;
    private const QUICK_DAYS = 31;
    private const QUICK_VISITS = 10000;
    private const KEPT_SECONDS = 300;
    private const METRICS = [
        'visitors' => 'Visitors', 'sessions' => 'Visits', 'views' => 'Page views', 'views_per_session' => 'Pages per visit', 'bounce_rate' => 'Bounce rate in %', 'seconds' => 'Seconds per visit',
        'returning_rate' => 'Returning in %', 'orders' => 'Orders', 'revenue' => 'Revenue in Rs', 'conversion_rate' => 'Conversion rate in %',
    ];

    /** AnalyticsOverview */
    public function overview(Request $request): Response
    {
        return self::answer(['live' => Live::people()] + self::made(self::traffic($request), 'overview', Overview::all(...)));
    }

    /** LiveTraffic */
    public function live(Request $request): Response
    {
        return self::answer(Live::all());
    }

    /** TrafficRow[] with TableMeta; ?by=&q=&sort=&page=&per_page=, ?format=csv downloads all rows */
    public function table(Request $request): Response
    {
        $traffic = self::traffic($request);
        $by = new Dimension($request->enum('by', Dimension::names(), 'page'));
        ['rows' => $rows, 'totals' => $totals] = self::made($traffic, "table $by->name", static fn (Traffic $traffic): array => [
            'rows' => $traffic->table($by),
            'totals' => $traffic->numbers($traffic->totals()[0]),
        ]);
        $rows = Table::search($rows, $request->query('q') ?? '', $by);
        $rows = Table::sort($rows, Table::sortOf($request->query('sort'), $by), $by);
        if ($request->query('format') === 'csv') {
            return Response::csv(self::filename($traffic, $by), ['Name', 'Details', ...array_values(self::METRICS)], array_map(
                static fn (array $row): array => [$row['label'], $row['note'], ...self::cells($row, array_keys(self::METRICS))],
                Table::cut($rows, 0, null, $by),
            ));
        }
        $perPage = $request->perPage(20, 100);
        return Response::paginated(Table::cut($rows, ($request->page() - 1) * $perPage, $perPage, $by), count($rows), $request->page(), $perPage, [
            'totals' => $totals,
            'state' => Counting::state(),
        ]);
    }

    /** PageTraffic; ?path= */
    public function page(Request $request): Response
    {
        $traffic = self::traffic($request);
        if ($traffic->filter->get('path') === null) {
            throw ApiException::validation(['path' => 'Choose a page.']);
        }
        return self::answer(self::made($traffic, 'page', PageReport::all(...)));
    }

    /** AnalyticsBehaviour */
    public function behaviour(Request $request): Response
    {
        return self::answer(self::made(self::traffic($request), 'behaviour', Behaviour::all(...)));
    }

    /** AnalyticsConversions */
    public function conversions(Request $request): Response
    {
        return self::answer(self::made(self::traffic($request), 'conversions', Conversions::all(...)));
    }

    /** VitalsReport */
    public function vitals(Request $request): Response
    {
        return self::answer(self::made(self::traffic($request), 'vitals', Vitals::all(...)));
    }

    /** CustomReport; ?by=&then=&sort=&limit=, ?format=csv&metrics= downloads it */
    public function report(Request $request): Response
    {
        $traffic = self::traffic($request);
        $by = new Dimension($request->enum('by', Dimension::names(), 'channel'));
        $then = $request->enum('then', array_values(array_diff(Dimension::names(), [$by->name])));
        $then = $then === null ? null : new Dimension($then);
        [$sort, $partSort] = array_map(static fn (Dimension $level): string => Table::sortOf($request->query('sort'), $level), [$by, $then ?? $by]);
        $limit = $request->int('limit', self::ROWS, 1, self::MAX_ROWS);
        $report = self::made($traffic, "report $by->name $then?->name $sort $partSort $limit", static function (Traffic $traffic) use ($by, $then, $sort, $partSort, $limit): array {
            $all = Table::sort($traffic->table($by), $sort, $by);
            $rows = Table::cut($all, 0, $limit, $by);
            [$now, $before] = array_map($traffic->numbers(...), $traffic->totals());
            return [
                'range' => $traffic->period->toArray(),
                'totals' => $now,
                'before' => $before,
                'rows' => $then === null ? $rows : self::withParts($traffic, $rows, $by, $then, $partSort),
                'is_cut' => count($all) > $limit,
            ];
        });
        return $request->query('format') === 'csv' ? self::download($request, $traffic, $report['rows'], $by, $then) : self::answer($report);
    }

    /** Puts the second level into the rows of the first. */
    private static function withParts(Traffic $traffic, array $rows, Dimension $by, Dimension $then, string $sort): array
    {
        $byRow = [];
        foreach ($traffic->split($by, $then, array_column($rows, 'key')) as $sum) {
            $byRow[(string) $sum['k1']][] = $sum;
        }
        return array_map(static function (array $row) use ($traffic, $byRow, $then, $sort): array {
            $parts = $traffic->rows($byRow[$row['key']] ?? [], $then, $traffic->kept(), 'k2');
            return $row + ['parts' => Table::cut(Table::sort($parts, $sort, $then), 0, $then->isTime ? null : self::PARTS, $then)];
        }, $rows);
    }

    private static function download(Request $request, Traffic $traffic, array $rows, Dimension $by, ?Dimension $then): Response
    {
        $metrics = array_values(array_intersect($request->csv('metrics'), Numbers::METRICS)) ?: Numbers::METRICS;
        $lines = [];
        foreach ($rows as $row) {
            foreach ($row['parts'] ?? [$row] as $line) {
                $lines[] = [$row['label'], ...($then === null ? [$row['note']] : [$line['label'], $line['note']]), ...self::cells($line, $metrics)];
            }
        }
        return Response::csv(self::filename($traffic, $by), ['Name', ...($then === null ? [] : ['Divided into']), 'Details', ...array_map(static fn (string $metric): string => self::METRICS[$metric], $metrics)], $lines);
    }

    /** @param list<string> $metrics */
    private static function cells(array $row, array $metrics): array
    {
        return array_map(static fn (string $metric): mixed => $row[$metric], $metrics);
    }

    private static function filename(Traffic $traffic, Dimension $by): string
    {
        return "visits-$by->name-{$traffic->period->from}-to-{$traffic->period->to}.csv";
    }

    /** What a report is made of. That of a long period or of very many visits takes seconds, changes little, and is kept for some minutes. */
    private static function made(Traffic $traffic, string $name, callable $make): array
    {
        if ($traffic->period->days() <= self::QUICK_DAYS && $traffic->kept() <= self::QUICK_VISITS) {
            return $make($traffic);
        }
        $key = md5(serialize([$name, $traffic->period->toArray(), $traffic->filter]));
        return FileCache::remember("visits:$key", self::KEPT_SECONDS, static fn (): array => $make($traffic));
    }

    private static function traffic(Request $request): Traffic
    {
        return new Traffic(Period::fromRequest($request), Filter::fromRequest($request));
    }

    private static function answer(array $report): Response
    {
        return Response::json($report, ['state' => Counting::state()]);
    }
}
