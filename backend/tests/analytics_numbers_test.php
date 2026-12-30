<?php
declare(strict_types=1);

require_once __DIR__ . '/analytics_fixtures.php';
require_once __DIR__ . '/analytics_sample.php';

use Gimt\Core\Db;

/*
 * The reports count in SQL. Here the same numbers are counted a second time, slowly and in another way, from every row of
 * some hundred believable visits.
 */
foreach (['Algebra', 'Biology', 'Chemistry'] as $name) {
    makeProduct(['name' => $name, 'slug' => strtolower($name)]);
}
SampleTraffic::fill(900, 80, 5);
$admin = signIn('manager');
$get = static function (string $path) use ($admin): array {
    $answer = $admin->send('GET', "/admin/analytics/$path");
    same(200, $answer['status'], "$path: " . json_encode($answer['error']));
    return $answer;
};
$views = $goals = [];
foreach (Db::all('SELECT * FROM visit_views ORDER BY id') as $view) {
    $views[$view['session_id']][] = $view;
}
$all = array_map(static fn (array $visit): array => $visit + ['pages' => $views[$visit['id']]], Db::all('SELECT * FROM visit_sessions'));

/** What a visit counts for: value of the dimension => its pages. */
function valuesOf(array $visit, string $by): array
{
    $pages = $visit['pages'];
    $inPages = static function (string $column) use ($pages): array {
        $groups = [];
        foreach ($pages as $page) {
            if ((string) $page[$column] !== '') {
                $groups[(string) $page[$column]][] = $page;
            }
        }
        return $groups;
    };
    $join = static fn (string ...$parts): string => implode(', ', array_filter($parts, 'strlen'));
    $value = match ($by) {
        'page' => $inPages('path'),
        'kind' => $inPages('kind'),
        'product' => $inPages('product_id'),
        'exit' => $visit['exit_path'],
        'region' => $visit['region'] === '' ? '' : $join($visit['region'], $visit['country']),
        'city' => $visit['city'] === '' ? '' : $join($visit['city'], $visit['region'], $visit['country']),
        'visitor' => $visit['is_returning'] ? 'returning' : 'new',
        'weekday' => date('N', strtotime($visit['day'])),
        'hour' => date('G', strtotime($visit['started_at'])),
        default => (string) $visit[$by],
    };
    return is_array($value) ? $value : ($value === '' && in_array($by, ['referrer', 'campaign', 'medium', 'term', 'content'], true) ? [] : [$value => $pages]);
}

/** The same as a row of a dimension: pages have the time of one look, not of all looks in a visit. */
function countedBy(string $by, array $parts): array
{
    $numbers = counted($parts);
    $looks = array_merge(...array_column($parts, 1));
    return in_array($by, ['page', 'kind', 'product'], true) ? ['seconds' => $looks === [] ? null : round(array_sum(array_column($looks, 'seconds')) / count($looks))] + $numbers : $numbers;
}

/** TrafficNumbers of some visits, given with the pages that count. @param list<array{array, array}> $parts */
function counted(array $parts): array
{
    $count = count($parts);
    $sum = static fn (callable $value): int|float => array_sum(array_map(static fn (array $part): int|float => $value(...$part), $parts));
    $views = $sum(static fn (array $visit, array $pages): int => count($pages));
    $rate = static fn (int|float $part, int $decimals = 1): ?float => $count === 0 ? null : round($part / $count * 100, $decimals);
    return [
        'visitors' => count(array_unique(array_map(static fn (array $part): string => $part[0]['visitor'], $parts))),
        'sessions' => $count,
        'views' => $views,
        'views_per_session' => $count === 0 ? null : round($views / $count, 2),
        'bounce_rate' => $rate($sum(static fn (array $visit): int => (int) (count($visit['pages']) === 1 && $visit['events'] === 0))),
        'seconds' => $count === 0 ? null : round($sum(static fn (array $visit, array $pages): int => array_sum(array_column($pages, 'seconds'))) / $count),
        'returning_rate' => $rate($sum(static fn (array $visit): int => $visit['is_returning'])),
        'orders' => $sum(static fn (array $visit): int => $visit['orders']),
        'revenue' => $sum(static fn (array $visit): int => $visit['revenue']) / 100,
        'conversion_rate' => $rate($sum(static fn (array $visit): int => (int) ($visit['orders'] > 0)), 2),
    ];
}

$day = static fn (int $ago): string => date('Y-m-d', strtotime("-$ago days"));
$between = static fn (string $from, string $to, string $until = '23:59:59'): array => array_values(array_filter($all, static fn (array $visit): bool => $visit['day'] >= $from && ($visit['day'] < $to || ($visit['day'] === $to && substr($visit['started_at'], 11) <= $until))));
$isEqual = static fn (array $expected, array $row): bool => array_filter(array_keys($expected), static fn (string $name): bool => $expected[$name] === null ? $row[$name] !== null : abs($expected[$name] - ($row[$name] ?? -1)) > 0.0001) === [];

test('every dimension gives the numbers that a second way of counting gives', static function () use ($get, $day, $between, $isEqual): void {
    $rows = 0;
    foreach (['channel', 'source', 'referrer', 'campaign', 'medium', 'term', 'content', 'landing', 'exit', 'country', 'region', 'city', 'language', 'device', 'browser', 'os', 'screen', 'visitor', 'day', 'weekday', 'hour', 'page', 'kind', 'product'] as $by) {
        foreach ([[30, 11, []], [70, 36, ['device' => 'phone']], [25, 25, []], [40, 11, ['channel' => 'search', 'region' => 'Bihar, IN']], [30, 11, ['path' => '/', 'visitor' => 'new']]] as [$from, $to, $filters]) {
            $days = $from - $to + 1;
            [$now, $before] = array_map(static fn (array $visits): array => array_filter($visits, static fn (array $visit): bool => array_filter(array_keys($filters), static fn (string $name): bool => !isset(valuesOf($visit, $name === 'path' ? 'page' : $name)[$filters[$name]])) === []), [$between($day($from), $day($to)), $between($day($from + $days), $day($to + $days))]);
            $expected = $earlier = [];
            foreach ($now as $visit) {
                foreach (valuesOf($visit, $by) as $value => $pages) {
                    $expected[$value][] = [$visit, $pages];
                }
            }
            foreach ($before as $visit) {
                foreach (valuesOf($visit, $by) as $value => $pages) {
                    $earlier[$value] = ($earlier[$value] ?? 0) + 1;
                }
            }
            // Nobody returned, and recognising is off: then the rate is not known, rather than 0.
            $unknown = array_sum(array_column($now, 'is_returning')) === 0 ? ['returning_rate' => null] : [];
            $answer = $get('table?' . http_build_query(['by' => $by, 'from' => $day($from), 'to' => $day($to), 'per_page' => 100] + $filters));
            check($isEqual($unknown + counted(array_map(static fn (array $visit): array => [$visit, $visit['pages']], array_values($now))), $answer['meta']['totals']), "totals of $by " . json_encode($filters));
            $found = array_filter($answer['data'], static fn (array $row): bool => $row['sessions'] > 0);
            same(count($expected), count($found), "rows of $by " . json_encode($filters));
            foreach ($found as $row) {
                $sums = $unknown + countedBy($by, $expected[$row['key']] ?? []);
                check($isEqual($sums, $row), "$by {$row['key']} " . json_encode([$filters, $sums, $row]));
                $was = $earlier[$row['key']] ?? 0;
                $isKnown = $from + $days <= 79;
                check(!$isKnown || $row['change'] === null ? !$isKnown || $was === 0 : abs($row['change'] - round(($row['sessions'] - $was) / $was * 100, 1)) < 0.0001, "change of $by {$row['key']}: {$row['change']} from $was");
                check(abs($row['share'] - round($row['sessions'] / count($now) * 100, 1)) < 0.0001, "share of $by {$row['key']}");
                $rows++;
            }
        }
    }
    check($rows > 800, "$rows rows compared");
});

test('and so does every second level', static function () use ($get, $day, $between, $isEqual): void {
    foreach ([['channel', 'page'], ['page', 'source'], ['kind', 'device'], ['device', 'kind'], ['kind', 'page'], ['product', 'kind'], ['weekday', 'hour'], ['region', 'city'], ['page', 'landing']] as [$by, $then]) {
        $rows = 0;
        foreach ($get("report?by=$by&then=$then&limit=500&from={$day(40)}&to={$day(11)}")['data']['rows'] as $row) {
            $expected = [];
            foreach ($between($day(40), $day(11)) as $visit) {
                $pages = valuesOf($visit, $by)[$row['key']] ?? null;
                foreach ($pages === null ? [] : valuesOf($visit, $then) as $value => $others) {
                    $both = array_filter($others, static fn (array $page): bool => in_array($page, $pages, true));
                    if ($both !== []) {
                        $expected[$value][] = [$visit, $both];
                    }
                }
            }
            same(min($then === 'hour' ? 24 : 20, count($expected)), count($row['parts']), "parts of $by {$row['key']} by $then");
            foreach ($row['parts'] as $part) {
                check($isEqual(countedBy($then, $expected[$part['key']]), $part), "$by {$row['key']}, $then {$part['key']}");
                $rows++;
            }
        }
        check($rows > 2, "$by, $then: $rows parts compared");
    }
});

test('totals, chart, splits and steps agree with each other', static function () use ($get, $day, $between, $isEqual): void {
    foreach ([[29, 0], [0, 0], [6, 0], [60, 0], [40, 10], [79, 0]] as [$from, $to]) {
        $period = "from={$day($from)}&to={$day($to)}";
        ['data' => $data] = $get("overview?$period");
        same(count($between($day($from), $day($to))), $data['totals']['sessions'], $period);
        foreach (['sessions', 'views', 'orders', 'revenue'] as $name) {
            check(abs(array_sum(array_column($data['series'], $name)) - $data['totals'][$name]) < 0.001, "chart of $name, $period");
        }
        $length = $from - $to + 1;
        if ($from + $length <= 79) {
            $until = $to === 0 ? date('H:i:s') : '23:59:59';
            $before = count($between($day($from + $length), $day($to + $length), $until));
            check(abs($before - $data['before']['sessions']) <= 1, "before, $period"); // a second can pass while this runs
            same($data['before']['sessions'], array_sum(array_map(static fn (array $point): int => $point['before']['sessions'], $data['series'])), "chart of the period before, $period");
        }
        foreach (['channels', 'devices', 'countries'] as $list) {
            same($data['totals']['sessions'], array_sum(array_column($data[$list], 'sessions')), "$list, $period");
        }
        same($data['totals']['sessions'], array_sum(array_merge(...$data['hours'])), "hours, $period");
        ['data' => $steps] = $get("conversions?$period");
        same([$data['totals']['sessions'], $data['totals']['orders']], [$steps['funnel'][0]['sessions'], $steps['totals']['orders']]);
        ['data' => $ways] = $get("behaviour?$period");
        same([$data['totals']['sessions'], $data['totals']['sessions'], $data['totals']['views']], [array_sum(array_column($ways['durations'], 'sessions')), array_sum(array_column($ways['depths'], 'sessions')), array_sum(array_column($ways['scroll'], 'views'))]);
        $page = $get("page?path=/&$period")['data'];
        same(array_sum(array_column($page['series'], 'views')), $page['totals']['views']);
    }
});

test('the 75th percentile is that of a sorted list', static function () use ($get, $day, $between): void {
    ['data' => $data] = $get("vitals?from={$day(40)}&to={$day(11)}");
    $pages = array_merge(...array_column($between($day(40), $day(11)), 'pages'));
    foreach ($data['metrics'] as $metric) {
        $values = array_column(array_filter($pages, static fn (array $page): bool => $page[$metric['name']] !== null), $metric['name']);
        sort($values);
        same($values[(int) ceil(count($values) * 0.75) - 1] / ($metric['name'] === 'cls' ? 1000 : 1), $metric['p75'], $metric['name']);
        check(abs($metric['good'] + $metric['middling'] + $metric['poor'] - 100) < 0.2 && $metric['samples'] === count($values), $metric['name']);
    }
});
