<?php
declare(strict_types=1);

require_once __DIR__ . '/analytics_fixtures.php';
require_once __DIR__ . '/analytics_sample.php';

use Gimt\Core\Config;

/** Compiles constants typed with their interfaces: tsc reports missing, extra and wrongly typed fields. */
function compiles(string $code): void
{
    $types = strtr(dirname(__DIR__, 2), '\\', '/') . '/frontend';
    $file = Config::storage('analytics-contract.ts');
    file_put_contents($file, "import type { PageMeta, SiteSettings } from '$types/src/types/api';\nimport type * as A from '$types/src/types/analytics';\n$code");
    exec('node ' . escapeshellarg("$types/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($file) . ' 2>&1', $output, $exit);
    check($exit === 0, "tsc:\n" . implode("\n", array_slice($output, 0, 30)));
}

test('every answer has the shape of its interface in analytics.ts', static function (): void {
    foreach (['Algebra', 'Biology', 'Chemistry'] as $name) {
        makeProduct(['name' => $name, 'slug' => strtolower($name), 'image' => 'products/a.webp']);
    }
    SampleTraffic::fill(4000, 60, 3);
    mkdir(Config::storage('location'));
    file_put_contents(Config::storage('location/1.mmdb'), mmdb(['1.0.0.0/8' => place('US')]));
    $admin = signIn('super_admin');
    $state = '{ state: A.AnalyticsState }';
    $config = ['by' => 'channel', 'then' => 'device', 'metrics' => ['sessions', 'orders'], 'filters' => ['country' => 'IN'], 'sort' => 'sessions', 'period' => '30d', 'chart' => 'bars'];
    $code = '';
    foreach ([
        ['GET', 'overview', 'AnalyticsOverview', $state], ['GET', 'live', 'LiveTraffic', $state], ['GET', 'table?by=region', 'TrafficRow[]', 'PageMeta & A.TableMeta'], ['GET', 'table?by=day', 'TrafficRow[]', 'PageMeta & A.TableMeta'],
        ['GET', 'page?path=/', 'PageTraffic', $state], ['GET', 'behaviour', 'AnalyticsBehaviour', $state], ['GET', 'conversions', 'AnalyticsConversions', $state], ['GET', 'vitals', 'VitalsReport', $state],
        ['GET', 'report?by=channel&then=page', 'CustomReport', $state], ['POST', 'reports', 'SavedReport', null, ['name' => 'Channels', 'config' => $config]],
        ['POST', 'reports', 'SavedReport', null, ['name' => 'Fixed days', 'config' => ['then' => null, 'filters' => [], 'period' => ['from' => '2026-01-01', 'to' => '2026-01-31']] + $config]],
        ['GET', 'reports', 'SavedReport[]'], ['GET', 'settings', 'AnalyticsSettings'],
        // A period without any visit: what is null must be allowed to be null.
        ['GET', 'overview?from=2020-01-01&to=2020-01-02', 'AnalyticsOverview', $state], ['GET', 'behaviour?from=2020-01-01&to=2020-01-02', 'AnalyticsBehaviour', $state], ['GET', 'conversions?from=2020-01-01&to=2020-01-02', 'AnalyticsConversions', $state],
        ['GET', 'vitals?from=2020-01-01&to=2020-01-02', 'VitalsReport', $state], ['GET', 'page?path=/&from=2020-01-01&to=2020-01-02', 'PageTraffic', $state],
    ] as $n => $row) {
        [$method, $path, $type, $meta, $body] = $row + [3 => null, 4 => null];
        $answer = $admin->send($method, "/admin/analytics/$path", $body);
        check($answer['status'] < 300, "$method $path: {$answer['status']} " . json_encode($answer['error']));
        check(!str_ends_with($type, '[]') || $answer['data'] !== [], "$path has rows to compare");
        if ($n < 8) {
            $empty = array_keys(array_filter((array) $answer['data'], static fn (mixed $value): bool => $value === []));
            same([], array_values(array_diff($empty, ['insights'])), "$path has something in every list");
        }
        $code .= "// $method $path\nexport const r$n: { data: A.$type; meta: " . ($meta ?? 'Record<string, never>') . " } = {$answer['response']->content()};\n";
    }
    compiles($code . 'export const counting: A.VisitCounting | null = ' . json_encode((new Browser())->send('GET', '/site')['data']['settings']['counting'] ?? 'missing') . ";\n");
});

test('names in PHP are those of analytics.ts', static function (): void {
    $list = static fn (array $names): string => json_encode(array_values($names));
    compiles('type Same<X, Y> = [X] extends [Y] ? ([Y] extends [X] ? true : false) : false;
        const goals = ' . $list(Gimt\Analytics\Batch::GOALS) . ' as const; export const a: Same<(typeof goals)[number], A.GoalName> = true;
        const kinds = ' . $list(Gimt\Analytics\Batch::KINDS) . ' as const; export const b: Same<(typeof kinds)[number], A.PageKind> = true;
        const vitals = ' . $list(Gimt\Analytics\Batch::VITALS) . ' as const; export const c: Same<(typeof vitals)[number], A.WebVital> = true;
        const channels = ' . $list(array_keys(Gimt\Analytics\Report\Dimension::CHANNELS)) . ' as const; export const d: Same<(typeof channels)[number], A.Channel> = true;
        const dimensions = ' . $list(Gimt\Analytics\Report\Dimension::names()) . ' as const; export const e: Same<(typeof dimensions)[number], A.Dimension> = true;
        const metrics = ' . $list(Gimt\Analytics\Report\Numbers::METRICS) . ' as const; export const f: Same<(typeof metrics)[number], A.ReportMetric> = true;
        const filters = ' . $list(Gimt\Analytics\Report\Filter::NAMES) . ' as const; export const g: Same<(typeof filters)[number], A.TrafficFilter> = true;');
    // Every channel a visit can get has a name in the reports.
    $lists = Gimt\Analytics\Lists::get(...);
    $channels = array_unique([...array_column($lists('websites'), 1), ...array_column($lists('sources'), 1), ...array_values($lists('mediums')), ...array_column($lists('apps'), 1)]);
    same([], array_values(array_diff($channels, array_keys(Gimt\Analytics\Report\Dimension::CHANNELS))));
});
