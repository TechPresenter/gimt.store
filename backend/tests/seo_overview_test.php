<?php
declare(strict_types=1);

require_once __DIR__ . '/seo_fixtures.php';

use Gimt\Console\Console;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Seo\Job;
use Gimt\Seo\Jobs;
use Gimt\Support\Integrations;

$owner = signIn('super_admin');
$overview = static fn (string $query = ''): array => $owner->send('GET', "/admin/seo/overview$query")['data'];
$tasks = static fn (array $data): array => array_column($data['tasks'], null, 'code');

test('a new shop has no marks it has not earned, and learns where to begin', static function () use ($overview, $tasks): void {
    $data = $overview();
    same(['technology' => null, 'content' => null, 'speed' => null, 'visibility' => null, 'all' => null], $data['scores']);
    same([null, null, null, null, null, null], [$data['organic'], $data['google'], $data['rankings'], $data['indexing'], $data['backlinks'], $data['vitals']]);
    same(['links' => null, 'backlinks' => 0], $data['broken']);
    $list = $tasks($data);
    same(['high', '/admin/seo/audit'], [$list['first_audit']['effect'], $list['first_audit']['href']]);
    same('low', $list['connect_search']['effect'], 'Google cannot visit a shop on this computer yet');
    foreach ($data['tasks'] as $task) {
        check($task['title'] !== '' && strlen($task['why']) > 20 && str_starts_with($task['href'], '/admin/') && !str_ends_with($task['title'], '.'), json_encode($task));
    }
});

$google = new GoogleStub();
$number = static fn (int|string|null $p75, array $shares): array => ['histogram' => array_map(static fn (float|string $share): array => ['start' => 0, 'density' => $share], $shares), 'percentiles' => ['p75' => $p75]];
$period = static fn (int $month): array => ['firstDate' => ['year' => 2026, 'month' => $month, 'day' => 1], 'lastDate' => ['year' => 2026, 'month' => $month, 'day' => 28]];

test('visitors’ measurements: once a day, and too few visitors are no error', static function () use ($google, $owner, $number, $period): void {
    $record = ['key' => [], 'metrics' => ['largest_contentful_paint' => $number(2600, [0.701, 0.2, 0.099]), 'interaction_to_next_paint' => $number(180, [0.9, 0.08, 0.02]), 'cumulative_layout_shift' => $number('0.31', [0.5, 0.2, 0.3])], 'collectionPeriod' => $period(11)];
    $history = ['metrics' => ['largest_contentful_paint' => ['percentilesTimeseries' => ['p75s' => [2800, null]]], 'cumulative_layout_shift' => ['percentilesTimeseries' => ['p75s' => ['0.30', '0.31']]]], 'collectionPeriods' => [$period(10), $period(11)]];
    $google->knows('crux', ['https://www.gimt.example|PHONE' => $record]);
    $google->knows('history', ['https://www.gimt.example|PHONE' => $history]);
    $answer = $owner->send('POST', '/admin/seo/sync/vitals');
    same([200, null], [$answer['status'], $answer['data']['message']]);
    $data = $owner->send('GET', '/admin/seo/vitals')['data'];
    same(['Whole shop', ''], [$data['pages'][0]['name'], $data['pages'][0]['path']]);
    $phone = $data['pages'][0]['phone'];
    same(['2026-11-01', '2026-11-28'], [$phone['from'], $phone['to']]);
    same([['lcp', 2600.0, 'middling', 70.1, 20.0, 9.9], ['inp', 180.0, 'good', 90.0, 8.0, 2.0], ['cls', 0.31, 'poor', 50.0, 20.0, 30.0]], array_map(static fn (array $m): array => [$m['name'], (float) $m['p75'], $m['rating'], (float) $m['good'], (float) $m['middling'], (float) $m['poor']], $phone['metrics']));
    same([['2026-10-28', 2800.0, null, 0.3], ['2026-11-28', null, null, 0.31]], array_map(static fn (array $h): array => [$h['to'], $h['lcp'] === null ? null : (float) $h['lcp'], $h['inp'], $h['cls']], $phone['history']));
    same([[], [], null], [$data['pages'][0]['computer']['metrics'], $data['pages'][1]['phone']['metrics'], $data['pages'][1]['phone']['from']], 'asked, but too few visitors');
    $body = $google->asked('queryRecord')[0];
    same(['https://www.gimt.example', 'PHONE', false], [$body['origin'], $body['formFactor'], isset($body['url'])]);
    $count = count($google->asked('queryRecord'));
    same([0, $count], [Jobs::run(3, 'vitals'), count($google->asked('queryRecord'))], 'once a day');

    $google->mode('crux_off');
    check(str_contains($owner->send('POST', '/admin/seo/sync/vitals')['data']['message'], 'Chrome UX Report API'), 'the owner learns what to switch on');
    $google->mode('');
});

test('the marks follow the documented rules', static function () use ($overview): void {
    $audit = Db::insert('seo_audits', ['max_pages' => 10, 'delay_ms' => 1, 'status' => 'finished', 'finished_at' => date('Y-m-d H:i:s'), 'score' => 60, 'high' => 1, 'medium' => 1, 'low' => 1, 'problems' => ['broken_link' => ['count' => 3, 'new' => 0, 'fixed' => 0], 'title_missing' => ['count' => 1, 'new' => 0, 'fixed' => 0]]]);
    $page = static fn (string $path): int => Db::insert('seo_audit_pages', ['audit_id' => $audit, 'path' => $path, 'path_hash' => sha1($path), 'state' => 'done', 'status' => 200, 'score' => 90]);
    [$one, $two] = [$page('/'), $page('/shop')];
    foreach ([[$one, 'broken_link'], [$one, 'broken_link'], [$one, 'title_missing'], [$two, 'slowish'], [null, 'sitemap_missing']] as [$id, $code]) {
        Db::insert('seo_audit_issues', ['audit_id' => $audit, 'page_id' => $id, 'code' => $code]);
    }
    makeProduct(['name' => 'Complete', 'slug' => 'complete', 'description' => 'x', 'image' => 'products/a.webp']);
    makeProduct(['name' => 'Bare', 'slug' => 'bare']);
    foreach ([['/', 40], ['/', 60], ['/shop', 90]] as [$path, $score]) {
        Db::insert('seo_speed_tests', ['path' => $path, 'strategy' => 'mobile', 'status' => 'done', 'score' => $score, 'finished_at' => date('Y-m-d H:i:s')]);
    }
    foreach (['/' => 'indexed', '/shop' => 'missing', '/blog' => 'waiting', '/x' => 'indexed', '/y' => 'unseen'] as $path => $state) {
        Db::insert('seo_index_pages', ['path' => $path, 'name' => 'x', 'kind' => 'static', 'state' => $state, 'checked_at' => $state === 'waiting' ? null : date('Y-m-d H:i:s')]);
    }
    $data = $overview();
    // technology: pages 92 and 98, minus 30 for the sitemap; content: pages 70 and 100, half the products; speed: the last tests; visibility: 2 of 4 pages
    same(['technology' => 65, 'content' => 68, 'speed' => 75, 'visibility' => 50, 'all' => 64], $data['scores']);
    same(3, $data['broken']['links']);
    same([5, 4, 2, ['missing', 'unseen']], [$data['indexing']['pages'], $data['indexing']['checked'], $data['indexing']['indexed'], array_column($data['indexing']['states'], 'state')]);
    same(['lcp', 'inp', 'cls'], array_column($data['vitals']['metrics'], 'name'));
});

test('visits and clicks stand beside the period before, only when there was one', static function () use ($overview): void {
    $visit = static fn (int $ago, string $channel, int $revenue = 0): int => Db::insert('visit_sessions', ['token' => bin2hex(random_bytes(11)), 'visitor' => bin2hex(random_bytes(11)), 'day' => date('Y-m-d', strtotime("-$ago days")), 'started_at' => date('Y-m-d H:i:s'), 'last_at' => date('Y-m-d H:i:s'), 'channel' => $channel, 'source' => 'Google', 'device' => 'phone', 'browser' => 'Chrome', 'os' => 'Android', 'landing' => '/', 'exit_path' => '/', 'orders' => $revenue > 0 ? 1 : 0, 'revenue' => $revenue]);
    $visit(0, 'search');
    same(null, $overview()['organic'], 'only today, which is not over');
    $visit(1, 'search', 49_950);
    $visit(3, 'search');
    $visit(3, 'direct');
    $visit(9, 'search');
    $data = $overview('?days=7')['organic'];
    same([['visits' => 2, 'orders' => 1, 'revenue' => 499.5], null, 7, date('Y-m-d', strtotime('-1 day'))], [$data['now'], $data['before'], count($data['series']), $data['to']], 'the days before are not complete');
    $visit(20, 'social');
    same(1, $overview('?days=7')['organic']['before']['visits']);

    foreach (range(1, 14) as $ago) {
        Db::insert('seo_search_days', ['day' => date('Y-m-d', strtotime("-$ago days")), 'clicks' => $ago <= 7 ? 10 : 5, 'impressions' => 100, 'position' => $ago <= 7 ? 8 : 12, 'is_final' => 1]);
    }
    $google = $overview('?days=7')['google'];
    same([70, 700, 8.0, 35, 12.0, 7], [$google['now']['clicks'], $google['now']['impressions'], (float) $google['now']['position'], $google['before']['clicks'], (float) $google['before']['position'], count($google['series'])]);
    same([null, 14], [($g = $overview('?days=28')['google'])['now'], count($g['series'])], 'a longer period is not filled yet');
});

test('the list of tasks names what was found, the largest effect first', static function () use ($overview, $tasks): void {
    Db::insert('seo_backlinks', ['url' => 'https://a.example/', 'url_hash' => sha1('a'), 'domain' => 'a.example', 'target' => '/gone', 'state' => 'live', 'kind' => 'follow', 'source' => 'hand', 'first_seen_at' => date('Y-m-d H:i:s'), 'last_seen_at' => date('Y-m-d H:i:s'), 'target_status' => 404, 'next_check_at' => '2099-01-01']);
    Db::insert('seo_misses', ['path' => '/gone-2', 'hits' => 4]);
    $data = $overview();
    $list = $tasks($data);
    same([3, 'medium', '/admin/seo/audit/pages?problem=broken_link'], [$list['audit_broken_link']['count'], $list['audit_broken_link']['effect'], $list['audit_broken_link']['href']]);
    same(['high', 'high', 'medium', 'medium', 'medium', 'high', 'medium', 'high'], array_map(static fn (string $code): string => $list[$code]['effect'], ['audit_title_missing', 'index_missing', 'first_words', 'misses', 'product_descriptions', 'links_missing', 'vitals_lcp', 'vitals_cls']));
    check(!isset($list['connect_search'], $list['vitals_inp'], $list['first_audit']), 'nothing that is done already');
    $order = array_map(static fn (array $task): int => ['high' => 0, 'medium' => 1, 'low' => 2][$task['effect']], $data['tasks']);
    $sorted = $order;
    sort($sorted);
    same($sorted, $order);
    same(['links' => 1, 'websites' => 1, 'new_30d' => 1, 'lost_30d' => 0], $data['backlinks']);
    Job::find('rankings')->pause('+1 hour', 'Google allows no more requests at the moment.');
    same(null, Job::find('rankings')->describe()['message'], 'a task that has never run has no row yet');
    Jobs::run(1, 'rankings');
    Job::find('rankings')->pause('+1 hour', 'Google allows no more requests at the moment.');
    same('Google allows no more requests at the moment.', $tasks($overview())['job_rankings']['why']);
});

test('one task that breaks does not stop the others, and none runs twice at the same time', static function (): void {
    Db::exec("REPLACE INTO seo_jobs (name, state) VALUES ('vitals', '{\"waiting\": \"broken\"}')");
    Jobs::run(5);
    $job = Job::find('vitals');
    check($job->isPaused() && str_contains($job->describe()['message'], 'stopped because of an error'), (string) $job->describe()['message']);
    check(Job::find('indexing')->describe()['done_at'] !== null, 'the others went on');
    $claimed = Job::claim('bing', 60);
    same([true, null], [$claimed !== null, Job::claim('bing', 60)]);
    $claimed->release();
    check(Job::claim('bing', 60) !== null, 'free again');
});

test('while the database is not up to date the panel and cron go on, and the new pages say what to do', static function () use ($owner): void {
    $names = ['seo_jobs', 'seo_keyword_days', 'seo_keywords', 'seo_search_days', 'seo_index_pages', 'seo_index_days', 'seo_backlinks', 'seo_field_data', 'visit_sessions'];
    $tables = new ReflectionProperty(Gimt\Seo\Tables::class, 'found');
    $tables->setValue(null, []);
    Db::pdo()->exec('SET FOREIGN_KEY_CHECKS = 0');
    foreach ($names as $name) {
        Db::pdo()->exec("RENAME TABLE $name TO away_$name");
    }
    try {
        $data = $owner->send('GET', '/admin/seo/overview');
        same([200, null, null, null, 0], [$data['status'], $data['data']['organic'], $data['data']['rankings'], $data['data']['backlinks'], $data['data']['broken']['backlinks']]);
        check($data['data']['scores']['technology'] === 65, 'what is there is shown');
        foreach (['/rankings', '/rankings/overview', '/indexing', '/backlinks/overview', '/bing', '/vitals'] as $path) {
            $answer = $owner->send('GET', "/admin/seo$path");
            check($answer['status'] === 409 && str_contains($answer['error']['message'], 'migrate'), "$path: {$answer['status']}");
        }
        same([200, 200, 200, 200], array_map(static fn (string $path): int => $owner->send('GET', $path)['status'], ['/site', '/admin/me', '/admin/seo/speed', '/admin/seo/health']));
        same('PASS', $owner->send('POST', '/admin/seo/search/inspect', ['path' => '/shop'])['data']['verdict'], 'the single check still works');
        same(0, Console::run(['seo:work']));
    } finally {
        foreach ($names as $name) {
            Db::pdo()->exec("RENAME TABLE away_$name TO $name");
        }
        Db::pdo()->exec('SET FOREIGN_KEY_CHECKS = 1');
        $tables->setValue(null, []);
    }
    same(200, $owner->send('GET', '/admin/seo/rankings')['status']);
});
