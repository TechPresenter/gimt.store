<?php
declare(strict_types=1);

require_once __DIR__ . '/analytics_fixtures.php';

use Gimt\Analytics\Archive;
use Gimt\Core\Db;
use Gimt\Support\Settings;

$page = static fn (int $seconds): array => ['path' => '/', 'kind' => 'home', 'seconds' => $seconds];
$old = date('Y-m-d', strtotime('-3 months'));
$older = date('Y-m-d', strtotime('-4 months'));
$rows = static fn (): array => array_map(static fn (string $table): int => Db::value("SELECT COUNT(*) FROM $table"), ['visit_sessions', 'visit_views', 'visit_events', 'visit_clicks', 'visit_days']);

test('cleaning up keeps the totals of old days and deletes their visits', static function () use ($page, $old, $older, $rows): void {
    pastVisit('one', "$older 10:00:00", [$page(10), $page(20)]);
    pastVisit('two', "$older 11:00:00", [$page(5)], ['visitor' => visitId('visitor of one'), 'is_returning' => 1]);
    pastVisit('three', "$old 12:00:00", [$page(60) + ['goals' => [['purchase', ['value' => 9900]]]]]);
    pastVisit('new', date('Y-m-d 00:00:00', strtotime('-1 day')), [$page(7)]);
    foreach ([$older, $old, date('Y-m-d')] as $day) {
        Db::insert('visit_clicks', ['day' => $day, 'path' => '/', 'target' => 'Menu', 'device' => 'phone', 'clicks' => 1]);
    }
    same(0, Archive::run(), 'nothing is older than 14 months');
    same([4, 5, 1, 3, 0], $rows());

    Settings::update(['counting' => ['keep_months' => 2]]);
    same(3 + 2, Archive::run(), 'three visits and two rows of clicks');
    same([1, 1, 0, 1, 2], $rows());
    same([[$older, 1, 2, 3, 1, 1, 35, 0, 0, 0], [$old, 1, 1, 1, 0, 0, 60, 1, 1, 9900]], array_map(static fn (array $day): array => array_map(static fn (mixed $value): mixed => is_numeric($value) ? (int) $value : $value, array_values($day)), Db::all('SELECT day, visitors, sessions, views, bounces, returning_visits, seconds, conversions, orders, revenue FROM visit_days ORDER BY day')));
    same(0, Archive::run(), 'a second time changes nothing');
    same(2, Db::value('SELECT COUNT(*) FROM visit_days'));

    pastVisit('straggler', "$older 13:00:00", [$page(1)]);
    same(1, Archive::run(), 'the totals of a day are written once; what is left of it is deleted');
    same('2', (string) Db::value('SELECT sessions FROM visit_days WHERE day = ?', [$older]));
});

test('the console cleans up, also in a database without the new tables', static function () use ($rows, $page, $older): void {
    $console = static function (): string {
        exec('"' . PHP_BINARY . '" ' . escapeshellarg(dirname(__DIR__) . '/bin/console.php') . ' cleanup 2>&1', $output, $exit);
        same(0, $exit, implode("\n", $output));
        return implode("\n", $output);
    };
    pastVisit('one more straggler', "$older 14:00:00", [$page(1)]);
    $console();
    same([1, 1, 0, 1, 2], $rows(), 'the console deleted the old visit');
    $tables = ['visit_events', 'visit_views', 'visit_sessions', 'visit_clicks', 'visit_days', 'visit_reports'];
    foreach ($tables as $table) {
        Db::exec("RENAME TABLE $table TO away_$table");
    }
    try {
        $console();
        same(200, (new Browser())->send('GET', '/site')['status']);
        $answer = signIn('super_admin')->send('GET', '/admin/analytics/overview');
        same([409, 'conflict'], [$answer['status'], $answer['error']['code']]);
        check(str_contains($answer['error']['message'], 'not set up yet'), $answer['error']['message']);
        same(200, signIn('super_admin')->send('GET', '/admin/me')['status']);
    } finally {
        foreach ($tables as $table) {
            Db::exec("RENAME TABLE away_$table TO $table");
        }
    }
});

test('only a Super Admin deletes everything, and saved reports stay', static function () use ($rows): void {
    Db::insert('visit_reports', ['name' => 'Kept', 'config' => []]);
    same(403, signIn('manager')->send('DELETE', '/admin/analytics/visits')['status']);
    same(1, $rows()[0]);
    $answer = signIn('super_admin')->send('DELETE', '/admin/analytics/visits');
    same([200, ['visits' => 0, 'views' => 0, 'since' => null]], [$answer['status'], $answer['data']['stored']]);
    same([0, 0, 0, 0, 0], $rows());
    same(1, Db::value('SELECT COUNT(*) FROM visit_reports'));
    same(1, Db::value("SELECT COUNT(*) FROM audit_logs WHERE action = 'analytics.clear'"));
});
