<?php
declare(strict_types=1);

require_once __DIR__ . '/integrations_fixtures.php';

use Gimt\Core\App;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\Request;
use Gimt\Support\Design\Versions;
use Gimt\Support\Permissions;

$admin = signIn('super_admin');
$fields = static fn (array $answer): array => array_keys((array) ($answer['error']['fields'] ?? []));
$book = makeProduct(['name' => 'Quantitative Aptitude', 'slug' => 'quantitative-aptitude', 'is_book' => 1, 'description' => '<p>Practice questions with answers.</p>', 'image' => 'products/a.webp']);

/** Method, path and callable of every admin route in routes/seo.php. */
preg_match_all("/\\\$r->(get|post|put|patch|delete)\\('([^']+)', \\[(?!SeoController)/", file_get_contents(dirname(__DIR__) . '/routes/seo.php'), $m, PREG_SET_ORDER);
$routes = array_map(static fn (array $r): array => [strtoupper($r[1]), '/admin/seo' . preg_replace(['/\{\w+:int\}/', '/\{part\}/'], ['999999', 'search'], $r[2])], $m);

test('every route asks for the seo permission, and guests are turned away', static function () use ($routes): void {
    check(count($routes) >= 50, count($routes) . ' routes');
    foreach (['guest' => new Browser(), 'support' => signIn('support')] as $who => $browser) {
        foreach ($routes as [$method, $path]) {
            same($who === 'guest' ? 401 : 403, $browser->send($method, $path, $method === 'GET' ? null : ['x' => 1])['status'], "$who $method $path");
        }
    }
    $viewer = array_values(array_filter(array_keys(Permissions::roles()), static fn (string $role): bool => Permissions::can($role, 'seo', 'view') && !Permissions::can($role, 'seo', 'edit')))[0] ?? null;
    if ($viewer !== null) {
        $browser = signIn($viewer);
        foreach ($routes as [$method, $path]) {
            $status = $browser->send($method, $path, $method === 'GET' ? null : ['x' => 1])['status'];
            $method === 'GET' ? check(in_array($status, [200, 404, 409], true), "$viewer $path: $status") : same(403, $status, "$viewer $method $path");
        }
    }
});

test('the meta editor lists every kind of page and stores texts where they belong', static function () use ($admin, $fields, $book): void {
    $list = $admin->send('GET', '/admin/seo/records?type=product&q=quantitative');
    same(['Quantitative Aptitude | GIMT.Store', 'pattern', 'Practice questions with answers.'], [$list['data'][0]['title'], $list['data'][0]['title_from'], $list['data'][0]['description']]);
    check($list['meta']['counts']['route'] >= 13, 'pages without a record are part of the list');

    $save = $admin->send('PUT', '/admin/seo/record', ['type' => 'product', 'key' => (string) $book, 'seo_title' => 'Aptitude for SSC and banks', 'seo_description' => null, 'focus_keyword' => 'aptitude', 'og_image' => '', 'noindex' => true]);
    same([200, 'Aptitude for SSC and banks | GIMT.Store', 'own', true], [$save['status'], $save['data']['title'], $save['data']['title_from'], $save['data']['is_hidden']]);
    same('Quantitative Aptitude | GIMT.Store', $save['data']['inherited']['title'], 'what an empty field would show');
    same(['Aptitude for SSC and banks', 'aptitude', 1], [Db::value('SELECT seo_title FROM products WHERE id = ?', [$book]), ...array_values(Db::one("SELECT focus_keyword, noindex FROM seo_meta WHERE type = 'product' AND record_key = ?", [$book]))]);
    same(['title' => 'Aptitude for SSC and banks | GIMT.Store', 'noindex' => true], array_intersect_key($admin->send('GET', '/seo/meta?path=/product/quantitative-aptitude')['data'], ['title' => 1, 'noindex' => 1]));

    $route = $admin->send('PUT', '/admin/seo/record', ['type' => 'route', 'key' => '/shop', 'seo_title' => 'All books and stationery', 'seo_description' => '', 'focus_keyword' => 'books', 'noindex' => false]);
    same([200, 'All books and stationery'], [$route['status'], $route['data']['title']]);
    same('All books and stationery', Db::value("SELECT title FROM seo_overrides WHERE path = '/shop'"));
    $admin->send('PUT', '/admin/seo/record', ['type' => 'route', 'key' => '/shop', 'seo_title' => '', 'noindex' => false]);
    same(null, Db::value("SELECT id FROM seo_overrides WHERE path = '/shop'"), 'an empty entry is removed');

    same([404, 422], [$admin->send('GET', '/admin/seo/record?type=product&key=999999')['status'], $admin->send('PUT', '/admin/seo/record', ['type' => 'product', 'key' => (string) $book, 'og_image' => 'https://evil.example/x.png'])['status']]);
});

test('bulk edit changes only what was sent, or nothing at all', static function () use ($admin, $fields, $book): void {
    $answer = $admin->send('PUT', '/admin/seo/records', ['rows' => [['type' => 'product', 'key' => (string) $book, 'noindex' => false], ['type' => 'route', 'key' => '/blog', 'seo_description' => 'News about exams']]]);
    same([200, false, 'Aptitude for SSC and banks', 'News about exams'], [$answer['status'], $answer['data'][0]['noindex'], $answer['data'][0]['seo_title'], $answer['data'][1]['description']]);
    same('aptitude', Db::value("SELECT focus_keyword FROM seo_meta WHERE type = 'product'"));
    $bad = $admin->send('PUT', '/admin/seo/records', ['rows' => [['type' => 'route', 'key' => '/blog', 'noindex' => true], ['type' => 'product', 'key' => (string) $book, 'seo_title' => str_repeat('x', 200)]]]);
    same([422, ['rows.1.seo_title'], 0], [$bad['status'], $fields($bad), Db::value("SELECT noindex FROM seo_overrides WHERE path = '/blog'")]);
    same(422, $admin->send('PUT', '/admin/seo/records', ['rows' => []])['status']);
});

test('patterns are previewed on real pages and saved', static function () use ($admin, $fields): void {
    $preview = $admin->send('POST', '/admin/seo/patterns/preview', ['type' => 'product', 'title' => 'Buy {name}', 'description' => '{name} for ₹{price}'])['data'];
    check(str_starts_with($preview[0]['title'], 'Buy '), $preview[0]['title']);
    same(['title'], $fields($admin->send('POST', '/admin/seo/patterns/preview', ['type' => 'product', 'title' => '{nmae}', 'description' => 'x'])));
    same(['product.title'], $fields($admin->send('PUT', '/admin/seo/patterns', ['product' => ['title' => 'Shop', 'description' => 'x']])));
    $saved = $admin->send('PUT', '/admin/seo/patterns', ['category' => ['title' => '{name} books[ | {store}]', 'description' => '{summary}']])['data'];
    same('{name} books[ | {store}]', array_column($saved, 'title', 'type')['category']);
    same('Test category books | GIMT.Store', $admin->send('GET', '/seo/meta?path=/category/test-category')['data']['title']);
});

test('redirects: import checks every line, refuses loops and chains, and clears the miss', static function () use ($admin): void {
    Db::insert('seo_misses', ['path' => '/old-1']);
    $send = static function (string $csv, bool $isTest) use ($admin): array {
        $path = Config::storage('import.csv');
        file_put_contents($path, $csv);
        $request = new Request('POST', '/api/v1/admin/seo/redirects/import', $isTest ? ['dry_run' => '1'] : [], null, ['x-gimt-client' => 'web', 'user-agent' => 'tests'], $admin->cookies, ['file' => ['name' => 'r.csv', 'type' => 'text/csv', 'tmp_name' => $path, 'error' => UPLOAD_ERR_OK, 'size' => strlen($csv)]], '', '203.0.113.5');
        return json_decode(App::handle($request)->content(), true)['data'];
    };
    $csv = "from_path,to_path,code\n/old-1,/shop,301\n/old-2,/old-1,301\n/a,/b,\n/b,/a,302\n/admin,/x,301\n/c,https://evil.example,301\n/d,/offers?x=1,999\n/Shop,/e,308\n";
    $test = $send($csv, true);
    same([2, 0, [3, 5, 6, 7, 8, 9], 0], [$test['added'], $test['changed'], array_column($test['errors'], 'line'), Db::value('SELECT COUNT(*) FROM redirects')]);
    same(2, $send($csv, false)['added']);
    same([['from_path' => '/old-1', 'to_path' => '/shop', 'code' => 301], ['from_path' => '/a', 'to_path' => '/b', 'code' => 301]], Db::all('SELECT from_path, to_path, code FROM redirects ORDER BY id'));
    same(null, Db::value("SELECT id FROM seo_misses WHERE path = '/old-1'"));
    same(['changed' => 1, 'unchanged' => 1], array_intersect_key($send("from_path;to_path\n/old-1;/shop\n/a;/c\n", false), ['unchanged' => 1, 'changed' => 1]));
    same(['changed' => 1, 'unchanged' => 1], array_intersect_key($send("from_path,to_path,code\n/old-1,/shop,302\n/a,/c,301\n", false), ['unchanged' => 1, 'changed' => 1]), 'another code is a change');
    same(['/a', '/c'], array_slice(array_values(csvRows($admin, '/admin/seo/redirects?format=csv&sort=path')[0]), 0, 2));
    same([], csvRows($admin, '/admin/seo/redirects?format=csv&q=nowhere'), 'only the heading line');
});

test('missing addresses can be ignored, removed and turned into a redirect', static function () use ($admin): void {
    $id = Db::insert('seo_misses', ['path' => '/product/quantitative-aptitud', 'hits' => 9]);
    FileCache::flush();
    $row = $admin->send('GET', '/admin/seo/misses')['data'][0];
    same(['/product/quantitative-aptitud', '/product/quantitative-aptitude'], [$row['path'], $row['suggestion']['path']]);
    $admin->send('PATCH', "/admin/seo/misses/$id", ['is_ignored' => true]);
    same([0, 1], [$admin->send('GET', '/admin/seo/misses')['meta']['total'], $admin->send('GET', '/admin/seo/misses?state=ignored')['meta']['total']]);
    same(201, $admin->send('POST', '/admin/seo/redirects', ['from_path' => $row['path'], 'to_path' => $row['suggestion']['path']])['status']);
    same(404, $admin->send('DELETE', "/admin/seo/misses/$id")['status'], 'gone with the redirect');
});

test('structured data, robots.txt and llms.txt are checked, saved and served', static function () use ($admin, $fields): void {
    $settings = $admin->send('GET', '/admin/seo/structured')['data']['settings'];
    $settings['organization'] = ['links' => ['https://www.youtube.com/@gimt'], 'alternate_name' => 'GIMT'] + $settings['organization'];
    $saved = $admin->send('PUT', '/admin/seo/structured', $settings);
    same([200, 'GIMT'], [$saved['status'], $saved['data']['settings']['organization']['alternate_name']]);
    same('GIMT', $admin->send('GET', '/seo/structured')['data']['organization']['alternateName']);
    // "Add" makes an empty row, and the preview asks at once.
    $empty = ['organization' => ['links' => ['', 'https://www.youtube.com/@gimt']] + $settings['organization']] + $settings;
    same([200, ['https://www.youtube.com/@gimt']], [($preview = $admin->send('POST', '/admin/seo/structured/preview', $empty))['status'], $preview['data']['settings']['organization']['links']]);
    $bad = ['shipping' => ['is_active' => true, 'handling_min' => 5, 'handling_max' => 1], 'local' => ['latitude' => 12, 'longitude' => null, 'hours' => [['days' => ['Monday'], 'opens' => '9', 'closes' => '18:00']]] + $settings['local']] + $settings;
    same(['local.hours.0.opens', 'local.latitude', 'shipping.handling_max'], $fields($admin->send('PUT', '/admin/seo/structured', $bad)));

    same(['rules.0.path'], $fields($admin->send('PUT', '/admin/seo/robots', ['rules' => [['agent' => '*', 'type' => 'disallow', 'path' => '/']], 'blocked_bots' => []])));
    $rules = ['rules' => [['agent' => '*', 'type' => 'disallow', 'path' => '/print/']], 'blocked_bots' => ['GPTBot']];
    same(false, $admin->send('POST', '/admin/seo/robots/test', $rules + ['agent' => 'Googlebot', 'path' => '/print/1'])['data']['allowed']);
    check(!str_contains($admin->send('GET', '/seo/robots')['data']['text'], '/print/'), 'a test saves nothing');
    $admin->send('PUT', '/admin/seo/robots', $rules);
    check(str_contains($admin->send('GET', '/seo/robots')['data']['text'], "Disallow: /print/"), 'saved');

    $admin->send('PUT', '/admin/seo/llms', ['is_active' => true, 'intro' => 'Books for exams.', 'notes' => '']);
    FileCache::flush();
    check(str_contains($admin->send('GET', '/seo/llms')['data']['text'], '> Books for exams.'), 'intro');
    $admin->send('PUT', '/admin/seo/llms', ['is_active' => false, 'intro' => '', 'notes' => '']);
    FileCache::flush();
    same(null, $admin->send('GET', '/seo/llms')['data']['text']);
});

test('alternative texts in bulk, and pages with few links with places for a new one', static function () use ($admin, $book): void {
    $image = Db::insert('product_images', ['product_id' => $book, 'path' => 'products/a.webp', 'sort_order' => 1]);
    Db::insert('product_images', ['product_id' => $book, 'path' => 'products/b.webp', 'sort_order' => 2]);
    $media = Db::insert('media', ['path' => 'misc/x.webp', 'original_name' => 'school-library-in-hisar.jpg']);
    $rows = $admin->send('GET', '/admin/seo/images?state=missing')['data'];
    same(['Quantitative Aptitude', 'Quantitative Aptitude, picture 2', 'School library in hisar'], array_column($rows, 'suggestion'));
    same(2, $admin->send('PUT', '/admin/seo/images', ['rows' => [['kind' => 'product', 'id' => $image, 'alt' => 'Cover'], ['kind' => 'media', 'id' => $media, 'alt' => 'Library']]])['data']['changed']);
    same(1, $admin->send('GET', '/admin/seo/images?state=missing')['meta']['missing']);

    Db::insert('blog_posts', ['slug' => 'ssc-tips', 'title' => 'SSC tips', 'body' => '<p>Start with Quantitative Aptitude every morning.</p>', 'status' => 'published', 'published_at' => date('Y-m-d H:i:s', time() - 60)]);
    $audit = Db::insert('seo_audits', ['max_pages' => 10, 'delay_ms' => 1, 'status' => 'finished', 'finished_at' => date('Y-m-d H:i:s'), 'score' => 90]);
    Db::insert('seo_audit_pages', ['audit_id' => $audit, 'path' => '/product/quantitative-aptitude', 'path_hash' => sha1('/product/quantitative-aptitude'), 'state' => 'done', 'status' => 200, 'indexable' => 1, 'title' => 'T', 'content_links' => 1]);
    $page = $admin->send('GET', '/admin/seo/links')['data'][0];
    same(['Quantitative Aptitude', 1, '/blog/ssc-tips', 'The text mentions “aptitude”'], [$page['name'], $page['links'], $page['suggestions'][0]['path'], $page['suggestions'][0]['reason']]);
});

test('every write leaves an audit row', static function (): void {
    $actions = Db::column("SELECT DISTINCT action FROM audit_logs WHERE action LIKE 'seo%' OR action LIKE 'redirect%'");
    same([], array_diff(['seo_meta.update', 'seo_settings.update', 'redirect.import', 'redirect.create', 'seo_miss.update', 'seo_images.update'], $actions));
});

test('landing pages of the visual editor are edited like every other page', static function () use ($admin): void {
    $page = ['id' => 'a', 'slug' => 'exam-sale', 'title' => 'Exam sale', 'seo_title' => 'Exam sale 2027', 'sections' => [['id' => 'gap', 'type' => 'spacer', 'settings' => []]]];
    $saved = $admin->send('PUT', '/admin/design', ['doc' => ['pages' => [$page]] + Versions::standard(), 'revision' => $admin->send('GET', '/admin/design')['data']['revision']]);
    same(200, $admin->send('POST', '/admin/design/publish', ['revision' => $saved['data']['revision']])['status']);
    $record = $admin->send('GET', '/admin/seo/records?q=/p/exam-sale')['data'][0];
    same(['route', 'Exam sale', 'Exam sale 2027 | GIMT.Store', 'page'], [$record['type'], $record['name'], $record['title'], $record['title_from']]);
    same('Exam sale 2027 | GIMT.Store', $admin->send('GET', '/admin/seo/record?type=route&key=/p/exam-sale')['data']['inherited']['title']);
    same(200, $admin->send('PUT', '/admin/seo/record', ['type' => 'route', 'key' => '/p/exam-sale', 'seo_title' => 'Books for your exam', 'focus_keyword' => 'exam sale'])['status']);
    same('Books for your exam', $admin->send('GET', '/seo/meta?path=/p/exam-sale')['data']['title']);
});
