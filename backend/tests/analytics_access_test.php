<?php
declare(strict_types=1);

require_once __DIR__ . '/analytics_fixtures.php';

use Gimt\Support\Permissions;
use Gimt\Support\Settings;

const REPORT = ['by' => 'channel', 'then' => null, 'metrics' => ['sessions'], 'filters' => [], 'sort' => 'sessions', 'period' => '7d', 'chart' => 'none'];

test('roles see and change what config/permissions.php says', static function (): void {
    foreach (array_keys(Permissions::roles()) as $role) {
        $browser = signIn($role);
        $can = static fn (string $resource, string $level): bool => Permissions::can($role, $resource, $level);
        foreach (['overview', 'live', 'table', 'behaviour', 'conversions', 'report', 'reports', 'settings'] as $path) {
            same($can('analytics', 'view') ? 200 : 403, $browser->send('GET', "/admin/analytics/$path")['status'], "$role $path");
        }
        same($can('analytics', 'view') || $can('seo', 'view') ? 200 : 403, $browser->send('GET', '/admin/analytics/vitals')['status'], "$role vitals");
        same($can('analytics', 'edit') ? 201 : 403, $browser->send('POST', '/admin/analytics/reports', ['name' => "Of $role", 'config' => REPORT])['status'], "$role saves a report");
        same($can('analytics', 'edit') ? 200 : 403, $browser->send('PUT', '/admin/analytics/settings', ['keep_months' => 13])['status'], "$role settings");
        foreach ([['POST', 'location'], ['DELETE', 'location'], ['POST', 'location/fetch'], ['DELETE', 'visits']] as [$method, $path]) {
            if ($role !== 'super_admin') {
                same(403, $browser->send($method, "/admin/analytics/$path")['status'], "$role $method $path");
            }
        }
    }
    foreach (['overview', 'vitals', 'settings'] as $path) {
        same(401, (new Browser())->send('GET', "/admin/analytics/$path")['status'], 'nobody signed in');
    }
});

test('what is counted can be changed, and the shop hears of it', static function (): void {
    $manager = signIn('manager');
    $site = static fn (): ?array => (new Browser())->send('GET', '/site')['data']['settings']['counting'];
    same(['recognise_returning' => false, 'skips_staff' => false], $site(), 'the shop runs on this computer, so the team is counted');
    ['data' => $data] = $manager->send('PUT', '/admin/analytics/settings', ['recognise_returning' => true, 'keep_months' => 6, 'is_on' => true, 'location' => 'x', 'hacked' => 1]);
    same([true, true, true, 6, [], null, 0], [$data['is_on'], $data['recognise_returning'], $data['skip_staff'], $data['keep_months'], $data['skip_addresses'], $data['location'], $data['stored']['visits']]);
    same(true, $site()['recognise_returning']);
    Gimt\Core\Config::override(['app.url' => 'https://shop.example', 'app.env' => 'production']);
    same(true, Gimt\Analytics\Counting::site(Settings::get('counting'))['skips_staff'], 'a public shop leaves out its team');
    Gimt\Core\Config::override(['app.url' => 'http://localhost:3100', 'app.env' => 'local']);
    $manager->send('PUT', '/admin/analytics/settings', ['is_on' => false]);
    same(null, $site());
    foreach ([['keep_months' => 0], ['keep_months' => 'long'], ['keep_months' => 61]] as $bad) {
        same(422, $manager->send('PUT', '/admin/analytics/settings', $bad)['status'], json_encode($bad));
    }
    same(6, Settings::get('counting.keep_months'));
});

test('addresses that are not counted belong to a Super Admin', static function (): void {
    $chief = signIn('super_admin');
    ['data' => $data] = $chief->send('PUT', '/admin/analytics/settings', ['skip_addresses' => [' 203.0.113.7 ', '', '2001:db8::/32', '203.0.113.7']]);
    same(['203.0.113.7', '2001:db8::/32'], $data['skip_addresses']);
    $answer = $chief->send('PUT', '/admin/analytics/settings', ['skip_addresses' => ['203.0.113.7', 'office']]);
    same([422, ['skip_addresses.1']], [$answer['status'], array_keys($answer['error']['fields'])]);
    $manager = signIn('manager');
    same(403, $manager->send('PUT', '/admin/analytics/settings', ['skip_addresses' => []])['status']);
    same(200, $manager->send('PUT', '/admin/analytics/settings', ['skip_addresses' => ['203.0.113.7', '2001:db8::/32'], 'is_on' => true])['status'], 'a form may send them back unchanged');
    // The other form for settings must not be a way around it.
    $chief->send('PUT', '/admin/settings', ['counting' => ['skip_addresses' => ['0.0.0.0/0']]]);
    same(['203.0.113.7', '2001:db8::/32'], Settings::get('counting.skip_addresses'));
    check(!isset($chief->send('GET', '/admin/settings')['data']['counting']), 'it has its own page');
});

test('saved reports are checked, changed and deleted', static function (): void {
    $manager = signIn('manager');
    $save = static fn (array $config, string $name = 'Phones'): array => $manager->send('POST', '/admin/analytics/reports', ['name' => $name, 'config' => $config + REPORT]);
    foreach ([['by' => 'password'], ['then' => 'x'], ['metrics' => []], ['metrics' => ['sessions', 'x']], ['sort' => 'x'], ['chart' => '3d'], ['period' => ['from' => '2026-13-01', 'to' => '2026-01-01']], ['period' => null], ['period' => ['from' => ['x']]]] as $bad) {
        same(422, $save($bad)['status'], json_encode($bad));
    }
    same(422, $save([], '')['status']);
    ['data' => $report] = $save(['metrics' => ['orders', 'sessions', 'orders'], 'filters' => ['device' => 'phone', 'city' => '', 'evil' => 'x', 'os' => ['a']], 'period' => ['from' => '2026-02-01', 'to' => '2026-01-01'], 'hacked' => 1]);
    same([['orders', 'sessions'], ['device' => 'phone'], ['from' => '2026-01-01', 'to' => '2026-02-01']], [$report['config']['metrics'], $report['config']['filters'], $report['config']['period']]);
    check(!isset($report['config']['hacked']) && str_starts_with($report['created_by'], 'Manager'), json_encode($report));
    same('{}', json_encode(json_decode($save([], 'No filter')['response']->content())->data->config->filters));
    ['data' => $changed] = $manager->send('PUT', "/admin/analytics/reports/{$report['id']}", ['name' => 'Tablets', 'config' => ['filters' => ['device' => 'tablet']] + REPORT]);
    same(['Tablets', 'tablet', $report['created_by']], [$changed['name'], $changed['config']['filters']['device'], $changed['created_by']]);
    same(200, $manager->send('DELETE', "/admin/analytics/reports/{$report['id']}")['status']);
    same(404, $manager->send('DELETE', "/admin/analytics/reports/{$report['id']}")['status']);
    same(404, $manager->send('PUT', "/admin/analytics/reports/{$report['id']}", ['name' => 'x', 'config' => REPORT])['status']);
});

test('strange questions get an answer', static function (): void {
    $manager = signIn('manager');
    foreach (['table?by=nothing&sort=x&page=-5&per_page=9999', 'table?by=product&page=99999', 'report?by=page&then=page&limit=0', 'overview?from=x&to=2026-99-99', 'overview?from[]=1&source[]=x', 'table?q=%25%27%22%5C', 'table?by=hour&q=x', 'vitals?path=/x&device=x', 'page?path=/nowhere'] as $path) {
        $status = $manager->send('GET', "/admin/analytics/$path")['status'];
        same($path === 'page?path=/nowhere' ? 404 : 200, $status, $path);
    }
    same(422, $manager->send('GET', '/admin/analytics/page')['status']);
});
