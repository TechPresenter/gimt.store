<?php
declare(strict_types=1);

require_once __DIR__ . '/seo_fixtures.php';

use Gimt\Core\Db;
use Gimt\Seo\Indexing\States;
use Gimt\Seo\Job;
use Gimt\Seo\Jobs;
use Gimt\Store\Seo\Sitemap;

$owner = signIn('super_admin');
$manager = signIn('manager');
foreach (['good', 'gone', 'hidden', 'twin', 'thin'] as $slug) {
    makeProduct(['name' => ucfirst($slug), 'slug' => $slug]);
}
$total = array_sum(array_map('count', Sitemap::data()));

test('Google’s answers become a state with an explanation, by its fixed values only', static function (): void {
    $answer = static fn (array $values): array => $values + ['verdict' => 'NEUTRAL', 'indexing' => 'INDEXING_ALLOWED', 'robots' => 'ALLOWED', 'fetch' => 'SUCCESSFUL', 'google_canonical' => null, 'crawled_at' => '2026-12-01T10:00:00Z', 'coverage' => 'Any new wording'];
    foreach ([
        'indexed' => ['verdict' => 'PASS'], 'hidden' => ['indexing' => 'BLOCKED_BY_META_TAG'], 'blocked' => ['robots' => 'DISALLOWED'], 'missing' => ['fetch' => 'NOT_FOUND'], 'looks_empty' => ['fetch' => 'SOFT_404'],
        'server_error' => ['fetch' => 'SERVER_ERROR'], 'no_access' => ['fetch' => 'ACCESS_FORBIDDEN'], 'redirect_error' => ['fetch' => 'REDIRECT_ERROR'], 'other_page' => ['google_canonical' => 'http://localhost:3100/other'],
        'unused' => ['google_canonical' => 'http://localhost:3100/page'], 'unseen' => ['crawled_at' => null, 'fetch' => 'PAGE_FETCH_STATE_UNSPECIFIED', 'robots' => null],
    ] as $state => $values) {
        same($state, States::of($answer($values), '/page'));
    }
    foreach (States::ALL as $state => [$severity, $title, $meaning, $fix]) {
        check($title !== '' && $meaning !== '' && ($severity === null) === ($fix === ''), "$state says what to do");
    }
});

test('without Search Console the state is clear, and the number of checks can be chosen', static function () use ($owner, $manager): void {
    $data = $owner->send('GET', '/admin/seo/indexing')['data'];
    same([false, 0, 0, ['is_on' => true, 'per_day' => 200]], [$data['is_connected'], $data['pages'], $data['checked'], $data['settings']]);
    same(409, $owner->send('POST', '/admin/seo/sync/indexing')['status']);
    same([422, 422], [$owner->send('PUT', '/admin/seo/indexing/settings', ['per_day' => 0])['status'], $owner->send('PUT', '/admin/seo/indexing/settings', ['per_day' => 1501])['status']]);
    same(['is_on' => true, 'per_day' => 4], $manager->send('PUT', '/admin/seo/indexing/settings', ['is_on' => true, 'per_day' => 4])['data']);
});

$google = new GoogleStub();
$pass = ['verdict' => 'PASS', 'coverageState' => 'Submitted and indexed', 'robotsTxtState' => 'ALLOWED', 'indexingState' => 'INDEXING_ALLOWED', 'pageFetchState' => 'SUCCESSFUL', 'lastCrawlTime' => '2026-12-20T08:00:00Z', 'googleCanonical' => 'https://www.gimt.example/x'];
$google->knows('pages', [
    '/' => $pass, '/product/good' => $pass,
    '/product/gone' => ['verdict' => 'NEUTRAL', 'coverageState' => 'Not found (404)', 'pageFetchState' => 'NOT_FOUND', 'lastCrawlTime' => '2026-12-20T08:00:00Z'],
    '/product/twin' => ['verdict' => 'NEUTRAL', 'coverageState' => 'Duplicate', 'pageFetchState' => 'SUCCESSFUL', 'googleCanonical' => 'https://www.gimt.example/product/good', 'lastCrawlTime' => '2026-12-20T08:00:00Z'],
    '/product/thin' => 'refused',
]);

test('the list follows the sitemap, and only the chosen number is asked in a day', static function () use ($google, $total): void {
    Jobs::run(10, 'indexing');
    same([$total, 4, 4], [Db::value('SELECT COUNT(*) FROM seo_index_pages'), count($google->asked('urlInspection')), Db::value('SELECT COUNT(*) FROM seo_index_pages WHERE checked_at IS NOT NULL')]);
    same(0, Jobs::run(5, 'indexing'), 'enough for today');
    same([$total, 4], array_values(Db::one('SELECT pages, checked FROM seo_index_days WHERE day = CURDATE()')));
});

test('a refused address does not stop the others, and the reasons are counted', static function () use ($google, $owner, $total): void {
    $owner->send('PUT', '/admin/seo/indexing/settings', ['is_on' => true, 'per_day' => 1500]);
    Jobs::run(60, 'indexing');
    same(0, Db::value("SELECT COUNT(*) FROM seo_index_pages WHERE state = 'waiting'"));
    $data = $owner->send('GET', '/admin/seo/indexing')['data'];
    same([$total, $total, 2, 1500 - $total], [$data['pages'], $data['checked'], $data['indexed'], $data['today']['left']]);
    $states = array_column($data['states'], null, 'state');
    same([1, 1, 1], [$states['missing']['count'], $states['other_page']['count'], $states['refused']['count']]);
    same(['high', '/admin/seo/redirects/redirects'], [$states['missing']['severity'], $states['missing']['href']]);
    same([2, $total], [$data['series'][0]['indexed'], $data['series'][0]['checked']]);
    $list = $owner->send('GET', '/admin/seo/indexing/pages?state=other_page');
    same([1, '/product/twin', 'https://www.gimt.example/product/good', '2026-12-20T13:30:00+05:30'], [$list['meta']['total'], $list['data'][0]['path'], $list['data'][0]['google_canonical'], $list['data'][0]['crawled_at']]);
    same(5, $owner->send('GET', '/admin/seo/indexing/pages?kind=products&sort=path')['meta']['total']);
    same($total, count(csvRows($owner, '/admin/seo/indexing/pages?format=csv')));
    check(str_contains($owner->send('GET', '/admin/seo/indexing/pages?q=thin')['data'][0]['coverage'], 'do not own'), 'Google’s reason is shown');
});

test('changed pages come before old results, and nobody is asked twice a day', static function () use ($google): void {
    same(0, Jobs::run(5, 'indexing'));
    Db::exec('UPDATE seo_index_pages SET checked_at = NOW() - INTERVAL 5 DAY, changed_at = NULL');
    Db::exec("UPDATE seo_index_pages SET checked_at = NOW() - INTERVAL 9 DAY WHERE path = '/shop'");
    Db::exec("UPDATE seo_index_pages SET changed_at = NOW() - INTERVAL 1 HOUR WHERE path = '/product/gone'");
    $before = count($google->asked('urlInspection'));
    $job = Job::claim('indexing', 60);
    foreach ([1, 2] as $i) {
        Gimt\Seo\Indexing\Inspector::step($job);
    }
    $job->release();
    same(['https://www.gimt.example/product/gone', 'https://www.gimt.example/shop'], array_map(static fn (string $url): string => str_replace('//gimt', '//www.gimt', $url), array_column(array_slice($google->asked('urlInspection'), $before), 'inspectionUrl')));
});

test('when Google’s limit is reached the work waits for the next day', static function () use ($google, $owner): void {
    $google->knows('pages', ['/' => 'quota'] + array_fill_keys(Db::column('SELECT path FROM seo_index_pages'), 'quota'));
    Db::exec('UPDATE seo_index_pages SET checked_at = NOW() - INTERVAL 3 DAY');
    Jobs::run(5, 'indexing');
    $job = Job::find('indexing');
    check($job->isPaused() && str_contains($job->describe()['message'], 'tomorrow'), (string) $job->describe()['message']);
    $midnight = (new DateTimeImmutable('tomorrow', new DateTimeZone('America/Los_Angeles')))->getTimestamp();
    same($midnight, (new DateTimeImmutable($job->describe()['next_at']))->getTimestamp(), 'Google’s day ends at midnight in California');
    $count = count($google->asked('urlInspection'));
    Jobs::run(5, 'indexing');
    same($count, count($google->asked('urlInspection')));
    $id = Db::value("SELECT id FROM seo_index_pages WHERE path = '/shop'");
    $answer = $owner->send('POST', "/admin/seo/indexing/pages/$id/check");
    same([409, true], [$answer['status'], str_contains($answer['error']['message'], 'no more requests')]);
});

test('one page is checked at once, and removed pages leave the list', static function () use ($google, $owner, $pass): void {
    $google->knows('pages', ['/shop' => $pass, '/product/gone' => $pass]);
    $id = Db::value("SELECT id FROM seo_index_pages WHERE path = '/shop'");
    $page = $owner->send('POST', "/admin/seo/indexing/pages/$id/check")['data'];
    same(['indexed', 'PASS', 'SUCCESSFUL'], [$page['state'], $page['verdict'], $page['fetch']]);
    same('PASS', $owner->send('POST', '/admin/seo/search/inspect', ['path' => '/product/gone'])['data']['verdict']);
    same('indexed', Db::value("SELECT state FROM seo_index_pages WHERE path = '/product/gone'"), 'the single check of Search Console counts as well');
    Db::exec("UPDATE products SET status = 'archived' WHERE slug = 'thin'");
    Gimt\Core\FileCache::flush();
    Gimt\Seo\Indexing\Inspector::readSitemap();
    same(null, Db::value("SELECT id FROM seo_index_pages WHERE path = '/product/thin'"));
    same(404, $owner->send('POST', '/admin/seo/indexing/pages/999999/check')['status']);
});

test('a page Google has trouble with does not stop the others for ever', static function () use ($google, $pass): void {
    $paths = Db::column('SELECT path FROM seo_index_pages ORDER BY id');
    $google->knows('pages', [$paths[0] => 'broken'] + array_fill_keys($paths, $pass));
    Db::exec("UPDATE seo_index_pages SET checked_at = NULL, state = 'waiting'");
    foreach ([1, 2] as $_) { // the second run is the one an hour later
        Job::find('indexing')->wake();
        Jobs::run(30, 'indexing');
    }
    same([$paths[0]], Db::column("SELECT path FROM seo_index_pages WHERE state = 'waiting'"));
});
