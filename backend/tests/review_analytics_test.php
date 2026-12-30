<?php
declare(strict_types=1);

require_once __DIR__ . '/analytics_fixtures.php';

use Gimt\Analytics\Archive;
use Gimt\Analytics\Mmdb;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Settings;

/** Cases found in the review of the visitor statistics. */
test('what somebody typed into the search stays out of titles, tags and clicks', static function (): void {
    visit(batch('asha', 'search', [
        'view' => ['path' => '/search', 'kind' => 'search', 'title' => 'Search results for “asha@example.org 98765 43210” | GIMT.Store'],
        'arrival' => arrival(['tags' => ['utm_source' => 'newsletter', 'utm_campaign' => 'sale@50', 'utm_content' => 'asha@example.org']]),
        'clicks' => [['target' => 'Search results for “asha@example.org”', 'kind' => 'dead', 'count' => 1], ['target' => 'Follow @gimt', 'kind' => 'click', 'count' => 1], ['target' => str_repeat('x', 74) . '@examp', 'kind' => 'click', 'count' => 1]],
    ]));
    same('Search', Db::value('SELECT title FROM visit_views WHERE token = ?', [visitId('search')]));
    same(['Newsletter', 'sale@50', null], [visitRow('asha')['source'], visitRow('asha')['campaign'], visitRow('asha')['content']]);
    same(['Follow @gimt', 'Search results for …', '…'], Db::column("SELECT target FROM visit_clicks WHERE path = '/search' ORDER BY target"));
});

test('a visit is counted when small letters need more room than capital ones', static function (): void {
    visit(batch('long', 'long', ['arrival' => arrival(['tags' => ['utm_source' => 'x', 'utm_campaign' => str_repeat("\u{130}", 120)]])]));
    same(120, mb_strlen(visitRow('long')['campaign'] ?? ''));
    same([], glob(Config::storage('logs/app-*.log')), 'nothing is written into the log');
});

test('no page in the panel leads to another website', static function (): void {
    foreach (['/\\evil.example/login', '//evil.example/login', "/\t/evil.example", '\\\\evil.example'] as $n => $path) {
        visit(batch("evil $n", "evil $n", ['view' => ['path' => $path]]));
        check(preg_match('~^/[/\\\\]~', visitRow("evil $n")['landing'] ?? '/') !== 1, $path);
    }
    same(null, visitRow('evil 0'));
});

test('one visit cannot make its own messages slower and slower', static function (): void {
    visit(batch('endless', 'page 0'));
    Db::exec('UPDATE visit_sessions SET views = 1000 WHERE token = ?', [visitId('endless')]);
    visit(batch('endless', 'page 1000'));
    visit(batch('endless', 'page 0', ['seconds' => 12]));
    same([1000, 12, 1], [visitRow('endless')['views'], visitRow('endless')['seconds'], Db::value('SELECT COUNT(*) FROM visit_views WHERE session_id = ?', [visitRow('endless')['id']])]);
});

test('one network has a limit for the day, too', static function (): void {
    Db::exec('DELETE FROM rate_limits');
    visit(batch('day 0', 'day 0'), PHONE, '192.0.2.44');
    same(2, Db::value('SELECT COUNT(*) FROM rate_limits'));
    Db::exec('UPDATE rate_limits SET hits = 40000 WHERE reset_at > NOW() + INTERVAL 1 HOUR');
    visit(batch('day 1', 'day 1'), PHONE, '192.0.2.44');
    visit(batch('day 2', 'day 2'), PHONE, '192.0.2.99');
    same([true, false, true], array_map(static fn (int $n): bool => visitRow("day $n") !== null, [0, 1, 2]));
});

test('nobody but a Super Admin empties the list of addresses that are not counted', static function (): void {
    signIn('super_admin')->send('PUT', '/admin/analytics/settings', ['skip_addresses' => ['198.51.100.7']]);
    foreach ([null, '', [], [null]] as $empty) {
        same(403, signIn('manager')->send('PUT', '/admin/analytics/settings', ['skip_addresses' => $empty])['status'], json_encode($empty));
    }
    same(['198.51.100.7'], Settings::get('counting.skip_addresses'));
    same([], signIn('super_admin')->send('PUT', '/admin/analytics/settings', ['skip_addresses' => null])['data']['skip_addresses']);
});

test('a place that repeats a long text without end is refused', static function (): void {
    // Every element of the list points to the same 100,000 letters.
    $list = static fn (int $count): RawValue => new RawValue(mmdbControl(11, $count) . str_repeat("\x20\x00", $count));
    $file = Config::storage('bomb.mmdb');
    file_put_contents($file, mmdb(['198.51.100.0/24' => new RawValue(mmdbControl(2, 100_000) . str_repeat('x', 100_000)), '203.0.113.0/24' => $list(4000)]));
    memory_reset_peak_usage();
    try {
        Mmdb::open($file)->find('203.0.113.5');
        $answer = 'read';
    } catch (RuntimeException $e) {
        $answer = $e->getMessage();
    }
    check(str_contains($answer, 'without end') && memory_get_peak_usage() < 60_000_000, "$answer, " . memory_get_peak_usage());
});

test('a period of which some visits are deleted already is not compared with', static function (): void {
    clearVisits();
    $page = ['path' => '/', 'kind' => 'home', 'seconds' => 5, 'goals' => [['search', ['label' => 'ncert']]]];
    for ($ago = 0; $ago < 60; $ago++) {
        $day = date('Y-m-d', strtotime("-$ago days"));
        foreach ([1, 2] as $n) {
            pastVisit("$ago days $n", "$day 00:00:00", [$page]);
        }
        Db::insert('visit_clicks', ['day' => $day, 'path' => '/', 'target' => 'Menu', 'device' => 'phone', 'clicks' => 2]);
    }
    $manager = signIn('manager');
    $numbers = static function (string $filter = '') use ($manager): array {
        FileCache::flush('visits');
        [$all, $does, $buys] = array_map(static fn (string $report): array => $manager->send('GET', "/admin/analytics/$report?$filter")['data'], ['overview', 'behaviour', 'conversions']);
        return [$all['totals']['sessions'], $all['before']['sessions'], $all['channels'][0]['change'], $does['before']['clicks'], $does['before']['searches'], $buys['goals'][0]['change'], $all['series'][0]['before']['sessions'] ?? null];
    };
    same([60, 60, 0, 0, 60, 0, 2], $numbers(), 'clicks are known per day only: with a day that is not over they are not compared');
    same($numbers(), $numbers('device=phone'));
    // Of the 30 days before these 30, the first 20 are gone.
    foreach (Db::all('SELECT day, COUNT(*) AS n FROM visit_sessions WHERE day <= CURDATE() - INTERVAL 40 DAY GROUP BY day') as ['day' => $day, 'n' => $n]) {
        Db::insert('visit_days', ['day' => $day, 'visitors' => $n, 'sessions' => $n, 'views' => $n, 'bounces' => 0, 'returning_visits' => 0, 'seconds' => 5 * $n, 'conversions' => 0, 'orders' => 0, 'revenue' => 0]);
    }
    Archive::run();
    same([60, 60, null, 0, 0, null, 2], $numbers(), 'the totals are still known');
    same([60, 0, null, 0, 0, null, null], $numbers('device=phone'), 'with a filter they are not');
});
