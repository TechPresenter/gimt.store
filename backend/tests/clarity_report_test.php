<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Clarity\Numbers;
use Gimt\Clarity\Store;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Settings;

putenv('APP_URL=https://www.gimt.example');
Config::load(Config::root());
$manager = signIn('manager');
$url = '/admin/analytics/clarity';
$ago = static fn (int $days): string => date('Y-m-d', strtotime("-$days days"));
/** Stores one part: [name => [sessions, more values]] */
$store = static function (string $day, int $days, string $part, array $rows, bool $isCut = false): void {
    $all = [];
    foreach ($rows as $name => $values) {
        $all[] = ['name' => (string) $name, 'sessions' => $values[0]] + ($values[1] ?? []) + array_fill_keys(Numbers::columns(), null);
    }
    Store::save($day, $days, new DateTimeImmutable("$day 05:36 +1 day"), $part, ['rows' => $all, 'is_cut' => $isCut]);
};
$empty = static fn (): int => Db::exec('DELETE FROM clarity_periods');

test('without any number the report is empty and says so', static function () use ($manager, $url): void {
    $report = $manager->send('GET', $url)['data'];
    same([null, null, null, null, [], [], null], [$report['totals'], $report['before'], $report['change'], $report['latest'], $report['blocks'], $report['insights'], $report['links']]);
    same([30, null, 0], [count($report['days']), $report['days'][29]['numbers'], $report['known_days']['now']]);
    $state = $report['state'];
    same(['', false, false, null, null, null, null, 10], [$state['project_id'], $state['is_running'], $state['connection']['has_token'], $state['next_fetch_at'], $state['last_fetch'], $state['first_day'], $state['last_day'], $state['calls']['left']]);
    check(str_starts_with($state['age_notice']['url'], 'https://learn.microsoft.com/') && str_contains($state['age_notice']['text'], 'under 18'), 'the rule of Microsoft');
    same([[], 0], [($pages = $manager->send('GET', "$url/pages"))['data'], $pages['meta']['total']]);
});

test('Clarity runs only with an ID, the switch and a public shop', static function () use ($manager, $url): void {
    $state = static fn (): array => array_values(array_intersect_key($manager->send('GET', "$url/connection")['data'], array_flip(['project_id', 'is_counting', 'is_public', 'is_running'])));
    Settings::update(['analytics' => ['clarity_id' => 'abc123xyz']]);
    same(['abc123xyz', true, true, true], $state());
    features(['analytics' => false]);
    same(['abc123xyz', false, true, false], $state());
    features(['analytics' => true]);
    putenv('APP_URL=http://localhost:3100');
    Config::load(Config::root());
    same(['abc123xyz', true, false, false], $state());
    putenv('APP_URL=https://www.gimt.example');
    Config::load(Config::root());
});

test('averages are weighted by visits, and visitors are not added up over days', static function () use ($manager, $url, $ago, $store): void {
    $store($ago(3), 1, 'total', ['' => [100, ['visitors' => 80, 'scroll' => 20, 'pages_per_session' => 2, 'rage' => 10, 'rage_share' => 10, 'bot_sessions' => 4]]]);
    $store($ago(2), 1, 'total', ['' => [300, ['visitors' => 200, 'scroll' => 60, 'pages_per_session' => 4, 'rage' => 6, 'rage_share' => 2]]]);
    $store($ago(5), 1, 'total', ['' => [200, ['visitors' => 100, 'scroll' => 40, 'rage' => 40, 'rage_share' => 8]]]);
    $store($ago(6), 1, 'total', ['' => [200, ['visitors' => 100, 'scroll' => 40, 'rage' => 40, 'rage_share' => 8]]]);
    $report = $manager->send('GET', "$url?from={$ago(4)}&to={$ago(1)}")['data'];
    $totals = $report['totals'];
    same([400, 140, 50.0, 3.5, 16, 4.0, 4, null], [$totals['sessions'], $totals['visitors_per_day'], (float) $totals['scroll'], $totals['pages_per_session'], $totals['trouble']['rage']['count'], (float) $totals['trouble']['rage']['share'], $totals['bot_sessions'], $totals['trouble']['dead']['share']]);
    same([['now' => 2, 'before' => 2], 400], [$report['known_days'], $report['before']['sessions']]);
    same([0.0, 40.0, 25.0, -50.0, null], [(float) $report['change']['sessions'], (float) $report['change']['visitors_per_day'], (float) $report['change']['scroll'], (float) $report['change']['trouble']['rage'], $report['change']['trouble']['dead']]);
    same([null, 100, 300, null], array_map(static fn (array $day): ?int => $day['numbers']['sessions'] ?? null, $report['days']));
    $longer = $manager->send('GET', "$url?from={$ago(12)}&to={$ago(1)}")['data'];
    same([null, 4], [$longer['change'], $longer['known_days']['now']], 'too few days are known to compare');
});

test('days that were fetched together are a block, never single days', static function () use ($manager, $url, $ago, $store, $empty): void {
    $empty();
    $store($ago(5), 1, 'total', ['' => [50, ['visitors' => 40]]]);
    $store($ago(2), 3, 'total', ['' => [300, ['visitors' => 250]]]);
    $report = $manager->send('GET', "$url?from={$ago(6)}&to={$ago(1)}")['data'];
    same([null, 50, null, null, null, null], array_map(static fn (array $day): ?int => $day['numbers']['sessions'] ?? null, $report['days']));
    same([[$ago(4), $ago(2), 3, 300]], array_map(static fn (array $b): array => [$b['from'], $b['to'], $b['days'], $b['numbers']['sessions']], $report['blocks']));
    same([350, 4, 40], [$report['totals']['sessions'], $report['known_days']['now'], $report['totals']['visitors_per_day']], 'the block counts for the sum');
    same([$ago(5), $ago(2)], [$report['state']['first_day'], $report['state']['last_day']]);
    foreach ([[3, 1], [6, 3]] as [$from, $to]) {
        same([], $manager->send('GET', "$url?from={$ago($from)}&to={$ago($to)}")['data']['blocks'], 'a block that reaches over the edge is left out');
    }
});

test('the times show by themselves whether Clarity adds them up', static function () use ($manager, $url, $ago, $store, $empty): void {
    $seconds = static fn (): ?int => $manager->send('GET', "$url?from={$ago(3)}&to={$ago(1)}")['data']['totals']['seconds'];
    $empty();
    $store($ago(2), 1, 'total', ['' => [100, ['total_time' => 6000, 'active_time' => 2000]]]);
    same(null, $seconds(), 'nobody can tell yet');
    $store($ago(2), 1, 'device', ['Mobile' => [60, ['total_time' => 3000]], 'PC' => [40, ['total_time' => 3000]]]);
    same(60, $seconds(), 'sums: 6,000 seconds in 100 visits');
    $store($ago(2), 1, 'total', ['' => [100, ['total_time' => 60, 'active_time' => 20]]]);
    $store($ago(2), 1, 'device', ['Mobile' => [60, ['total_time' => 50]], 'PC' => [40, ['total_time' => 75]]]);
    same(60, $seconds(), 'averages');
});

test('the list of pages can be searched, sorted, paged and downloaded', static function () use ($manager, $url, $ago, $store, $empty): void {
    $empty();
    makeProduct(['name' => 'Indian Polity', 'slug' => 'polity']);
    FileCache::flush('catalog');
    $store($ago(2), 1, 'page', [
        '/' => [200, ['scroll' => 50, 'rage' => 4, 'rage_share' => 2, 'dead_share' => 10]], '/product/polity' => [100, ['scroll' => 30, 'rage' => 30, 'rage_share' => 20]],
        '/cart' => [1, ['rage' => 1, 'rage_share' => 100]], '/account/orders/*' => [5, []],
    ], true);
    $store($ago(3), 1, 'page', ['/' => [200, ['scroll' => 70, 'rage' => 8, 'rage_share' => 4, 'dead_share' => 20]]]);
    $list = static fn (string $query): array => $manager->send('GET', "$url/pages?from={$ago(4)}&to={$ago(1)}&$query");
    $paths = static fn (string $query): array => array_column($list($query)['data'], 'path');
    same(['/', '/product/polity', '/cart', '/account/orders/*'], $paths(''), 'by all visits with trouble');
    same(['/product/polity', '/', '/cart', '/account/orders/*'], $paths('sort=rage'));
    same(['/product/polity', '/', '/account/orders/*', '/cart'], $paths('sort=scroll'));
    same([['/', '/product/polity', '/account/orders/*', '/cart'], ['/', '/account/orders/*', '/cart', '/product/polity']], [$paths('sort=sessions'), $paths('sort=path')]);
    same([['/product/polity'], ['/product/polity'], []], [$paths('q=indian+pol'), $paths('q=/PRODUCT'), $paths('q=polity+x')]);
    $answer = $list('per_page=2&page=2');
    same([2, 4, 2, true], [count($answer['data']), $answer['meta']['total'], $answer['meta']['known_days'], $answer['meta']['is_cut']]);
    $home = $list('')['data'][0];
    same([400, 60.0, 12, 3.0, 15.0, null], [$home['sessions'], (float) $home['scroll'], $home['trouble']['rage']['count'], (float) $home['trouble']['rage']['share'], (float) $home['trouble']['dead']['share'], $home['trouble']['click_error']['share']]);
    same(['Indian Polity', null], [$list('q=polity')['data'][0]['title'], $list('q=orders')['data'][0]['heatmap_url']]);
    same('https://clarity.microsoft.com/projects/view/abc123xyz/heatmaps?date_h=Last%203%20days&url_h=https%3A%2F%2Fwww.gimt.example%2Fproduct%2Fpolity', $list('q=polity')['data'][0]['heatmap_url']);
    $csv = csvRows($manager, "$url/pages?from={$ago(4)}&to={$ago(1)}&format=csv");
    same([4, '/', '400', '60', '12', '3'], [count($csv), $csv[0]['Page'], $csv[0]['Visits'], $csv[0]['Average scroll depth %'], $csv[0]['Rage clicks'], $csv[0]['Visits with it %: Rage clicks']]);
    same(['Indian Polity', 16], [$csv[1]['Title'], count($csv[0])]);
    same($paths(''), $paths('sort=visitors'), 'unknown words change nothing');
});

test('sentences only with a number behind them, and with a way into Clarity', static function () use ($manager, $url, $ago, $store, $empty): void {
    $report = static fn (): array => $manager->send('GET', "$url?from={$ago(2)}&to={$ago(1)}")['data'];
    $empty();
    $bad = ['rage_share' => 12, 'dead_share' => 9, 'script_error_share' => 3, 'scroll' => 33];
    $store($ago(2), 1, 'total', ['' => [99, $bad]]);
    same([], $report()['insights'], 'below 100 visits nothing is said');
    $store($ago(2), 1, 'total', ['' => [400, $bad]]);
    $store($ago(4), 1, 'total', ['' => [400, ['rage_share' => 6, 'dead_share' => 20, 'script_error_share' => 3]]]);
    $store($ago(2), 1, 'page', ['/checkout' => [150, ['rage_share' => 31.5]], '/rare' => [3, ['rage_share' => 100]]]);
    $store($ago(2), 1, 'device', ['Mobile' => [300, ['rage_share' => 15]], 'PC' => [100, ['rage_share' => 3]], '' => [100, ['rage_share' => 0]]]);
    $found = $report()['insights'];
    same(['high', 'medium', 'medium', 'info', 'good'], array_column($found, 'severity'));
    same(['Rage clicks in 12% of the visits', 'Page errors in 3% of the visits', 'Rage clicks differ between devices', 'Visitors see 33% of a page on average', 'Dead clicks: down to 9% of the visits'], array_column($found, 'title'));
    check(str_ends_with($found[0]['text'], 'In the period before it was 6%. Of the pages with at least 100 visits it happens most on /checkout: 31.5% of 150 visits.'), $found[0]['text']);
    same('Mobile: 15% of the visits. PC: 3% of the visits.', $found[2]['text']);
    same('https://clarity.microsoft.com/projects/view/abc123xyz/impressions?date=Last%203%20days&rageClickCount=1', $found[0]['url']);
    same('https://clarity.microsoft.com/projects/view/abc123xyz/dashboard?date=Last%203%20days', $found[1]['url'], 'Clarity has no filter for errors');
});

test('splits name their share and the days they rest on', static function () use ($manager, $url, $ago, $store, $empty): void {
    $empty();
    $store($ago(2), 1, 'total', ['' => [100]]);
    $store($ago(3), 1, 'total', ['' => [100]]);
    $store($ago(2), 1, 'source', ['google' => [75], '' => [25]]);
    $splits = $manager->send('GET', "$url?from={$ago(4)}&to={$ago(1)}")['data']['splits'];
    same(['device', 'browser', 'os', 'country', 'source'], array_keys($splits));
    same([1, [['google', 75], ['', 25]], 0, []], [$splits['source']['known_days'], array_map(static fn (array $r): array => [$r['name'], $r['share']], $splits['source']['rows']), $splits['device']['known_days'], $splits['device']['rows']]);
});

test('who may see visitor statistics may see these', static function () use ($url): void {
    foreach (['catalog' => 200, 'accounts' => 200, 'orders' => 403, 'support' => 403] as $role => $status) {
        $who = signIn($role);
        same([$status, $status], [$who->send('GET', $url)['status'], $who->send('GET', "$url/pages")['status']], $role);
    }
});
