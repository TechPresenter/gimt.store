<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Store\Content\Design;
use Gimt\Store\Content\SectionData;
use Gimt\Support\CategoryTree;
use Gimt\Support\Design\Document;
use Gimt\Support\Design\Upgrade;
use Gimt\Support\Design\Versions;
use Gimt\Support\Settings;

require_once __DIR__ . '/admin_ops_fixtures.php';

$admin = signIn('super_admin');
$visitor = new Browser();
$get = static fn (string $path): array => $visitor->send('GET', $path);
$local = static fn (int $minutes): string => date('Y-m-d\TH:i', time() + $minutes * 60);
/** Publishes the original design with these parts instead. */
$publish = static function (array $parts) use ($admin): array {
    $revision = $admin->send('GET', '/admin/design')['data']['revision'];
    $saved = $admin->send('PUT', '/admin/design', ['doc' => $parts + Versions::standard(), 'revision' => $revision]);
    same(200, $saved['status'], json_encode($saved['error']));
    $answer = $admin->send('POST', '/admin/design/publish', ['revision' => $saved['data']['revision']]);
    same(200, $answer['status'], json_encode($answer['error']));
    return $answer['data'];
};
$section = static fn (string $id, string $type, array $settings = [], array $base = []): array => $base + ['id' => $id, 'type' => $type, 'settings' => $settings];

test('a shop without a stored design shows the original one', static function () use ($get): void {
    same(0, Db::value('SELECT COUNT(*) FROM design_versions'));
    $site = $get('/site')['data'];
    same(['theme', 'header', 'footer', 'css', 'floating', 'popups', 'hi'], array_keys($site['design']));
    same(['settings', 'design', 'categories', 'collections', 'popular_exams', 'features', 'maintenance'], array_keys($site));
    same(['Offers and deals', 2], [($offers = $get('/offers')['data'])['title'], count($offers['banners'])]);
    same(0, Db::value('SELECT COUNT(*) FROM design_versions'), 'reading stores nothing');
});

test('visitors see only what is switched on and inside its dates', static function () use ($get, $publish, $section, $local): void {
    $times = static fn (?string $from, ?string $until): array => ['starts_at' => $from, 'ends_at' => $until];
    $banner = static fn (string $id, array $more = []): array => $more + ['id' => $id, 'look' => 'exam', 'title' => $id];
    $popup = static fn (string $id, array $more = []): array => $more + ['id' => $id, 'name' => $id, 'title' => $id];
    Db::insert('coupons', ['code' => 'PAUSED', 'title' => 'x', 'type' => 'fixed', 'value' => '50.00', 'is_active' => 0]);
    $publish([
        'home' => ['sections' => [
            $section('now', 'spacer', base: $times($local(-5), $local(5))), $section('later', 'spacer', base: $times($local(5), null)), $section('over', 'spacer', base: $times(null, $local(-1))),
            $section('hidden', 'spacer', base: ['hidden' => true]), $section('named', 'spacer', base: ['name' => 'Private note']),
            $section('cards', 'promo_cards', ['banners' => [$banner('shown'), $banner('off', ['hidden' => true]), $banner('old', $times(null, $local(-1)))]]),
            $section('no-cards', 'trio_banners', ['banners' => [$banner('soon', $times($local(5), null))]]),
            $section('wide', 'exam_banner', ['banner' => $banner('wide-1', ['hidden' => true])]),
            $section('sale', 'countdown', ['title' => 'Over', 'ends_at' => $local(-1), 'hide_when_over' => true]), $section('done', 'countdown', ['title' => 'Over', 'ends_at' => $local(-1), 'hide_when_over' => false]),
        ]],
        'offers' => ['title' => 'Deals', 'subtitle' => null, 'banners' => [$banner('a'), $banner('b', ['hidden' => true])]],
        'popups' => [$popup('live'), $popup('off', ['active' => false]), $popup('next', $times($local(5), null)), $popup('counted', ['countdown_to' => $local(-1)]), $popup('counting', ['countdown_to' => $local(5)])],
        'floating' => [
            'items' => array_map(static fn (string $id, array $more): array => $more + ['id' => $id, 'name' => $id, 'kind' => 'back_to_top', 'label' => 'Up'], ['up', 'none', 'soon'], [[], ['active' => false], ['rules' => $times($local(5), null)]]),
            'bars' => array_map(static fn (string $id, array $more): array => $more + ['id' => $id, 'name' => $id, 'texts' => [['id' => "$id-text", 'text' => 'Sale']]], ['bar', 'ended', 'counted-down', 'no-coupon'], [[], ['rules' => $times(null, $local(-1))], ['countdown_to' => $local(-1)], ['coupon_code' => 'PAUSED']]),
        ],
        'hi' => ['Sale' => 'सेल'],
    ]);
    $home = $get('/home')['data'];
    same(['sections'], array_keys($home));
    same(['now', 'named', 'cards', 'done'], array_column($home['sections'], 'id'));
    same(['shown'], array_column($home['sections'][2]['settings']['banners'], 'id'));
    same([['live', 'counting'], ['up'], ['bar'], 'सेल'], [array_column(($design = $get('/site')['data']['design'])['popups'], 'id'), array_column($design['floating']['items'], 'id'), array_column($design['floating']['bars'], 'id'), $design['hi']['Sale']]);
    same([[null], ['']], [array_values(array_unique(array_column($home['sections'], 'name'))), array_values(array_unique(array_column([...$design['popups'], ...$design['floating']['items'], ...$design['floating']['bars']], 'name')))], 'names are for the staff');
    same(['Deals', null, ['a']], [($offers = $get('/offers')['data'])['title'], $offers['subtitle'], array_column($offers['banners'], 'id')]);
});

test('every kind of section gets its data, with one query per kind', static function () use ($get, $publish, $section): void {
    $stationery = Db::insert('categories', ['name' => 'Stationery', 'slug' => 'stationery']);
    $pens = Db::insert('categories', ['name' => 'Pens', 'slug' => 'pens', 'parent_id' => $stationery]);
    $brand = Db::insert('brands', ['name' => 'Camlin', 'slug' => 'camlin', 'is_featured' => 1]);
    $exam = Db::insert('terms', ['type' => 'exam', 'name' => 'UPSC', 'slug' => 'upsc']);
    Db::insert('terms', ['type' => 'class', 'name' => 'Class 9', 'slug' => 'class-9']);
    $cheap = makeProduct(['name' => 'Cheap', 'category_id' => $pens, 'price' => '10.00', 'is_new' => 1]);
    $dear = makeProduct(['name' => 'Dear', 'category_id' => $pens, 'price' => '90.00', 'brand_id' => $brand, 'is_bestseller' => 1, 'sold_count' => 9]);
    $draft = makeProduct(['name' => 'Draft', 'category_id' => $pens, 'status' => 'draft']);
    Db::insert('product_terms', ['product_id' => $cheap, 'term_id' => $exam]);
    Db::insert('collections', ['name' => 'Picks', 'slug' => 'picks', 'mode' => 'rule', 'rules' => ['max_price' => 50]]);
    Db::insert('deals', ['product_id' => $dear, 'deal_price' => '50.00', 'starts_at' => date('Y-m-d H:i:s', time() - 60), 'ends_at' => date('Y-m-d H:i:s', time() + 3600), 'is_deal_of_day' => 1]);
    Db::insert('coupons', ['code' => 'OK', 'title' => 'x', 'type' => 'fixed', 'value' => '50.00', 'is_public' => 1]);
    Db::insert('reviews', ['product_id' => $dear, 'author_name' => 'Asha', 'rating' => 5, 'body' => 'Good', 'status' => 'approved', 'is_featured' => 1]);
    Db::insert('blog_posts', ['slug' => 'plan', 'title' => 'Plan', 'body' => 'x', 'status' => 'published', 'published_at' => date('Y-m-d H:i:s', time() - 60)]);
    CategoryTree::flush();

    $rail = static fn (string $type, ?string $slug = null, array $more = []): array => ['title' => 'x', 'source' => $more + ['type' => $type, 'slug' => $slug]];
    $sources = [
        'category' => ['stationery', ['Dear', 'Cheap']], 'collection' => ['picks', ['Dear', 'Cheap']], 'exam' => ['upsc', ['Cheap']], 'brand' => ['camlin', ['Dear']], 'class' => ['nothing', []],
        'bestsellers' => [null, ['Dear']], 'new' => [null, ['Cheap']], 'trending' => [null, []], 'combos' => [null, []],
    ];
    $sections = array_map(static fn (string $type, array $s): array => $section("from-$type", 'products', $rail($type, $s[0])), array_keys($sources), $sources);
    $sections[] = $section('sorted', 'products', $rail('category', 'stationery', ['sort' => 'price_asc', 'limit' => 1]));
    $sections[] = $section('picked', 'products', $rail('manual', null, ['ids' => [$cheap, $draft, $dear], 'limit' => 1]));
    $sections[] = $section('best', 'bestsellers', ['title' => 'x', 'tabs' => [['id' => 'one', 'label' => 'A', 'source' => ['type' => 'category', 'slug' => 'pens']], ['id' => 'two', 'label' => 'B', 'source' => ['type' => 'combos']]]]);
    foreach (['books_by_exam', 'shop_by_goal', 'shop_by_category', 'brands', 'offers', 'reviews', 'blog_posts', 'recently_viewed'] as $type) {
        $sections[] = $section(strtr($type, '_', '-'), $type, ['title' => 'x']);
    }
    $sections[] = $section('own-cards', 'shop_by_category', ['title' => 'x', 'source' => 'custom', 'tiles' => [['id' => 'a', 'label' => 'A', 'url' => '/shop']]]);
    $sections[] = $section('only-exams', 'shop_by_goal', ['show_classes' => false, 'show_courses' => false]);
    $only = array_filter($sections, static fn (array $s): bool => $s['id'] !== 'only-exams'); // one per page
    $publish(['home' => ['sections' => array_values($only)]]);

    $data = array_column($get('/home')['data']['sections'], 'data', 'id');
    foreach ($sources as $type => [, $names]) {
        same($names, array_column($data["from-$type"]['products'], 'name'), $type);
    }
    same([['Cheap'], ['Cheap', 'Dear']], [array_column($data['sorted']['products'], 'name'), array_column($data['picked']['products'], 'name')]);
    same([['Dear', 'Cheap'], [], 'Dear'], [array_column($data['best']['tabs']['one'], 'name'), $data['best']['tabs']['two'], $data['best']['deal']['product']['name']]);
    same([['UPSC'], ['Class 9'], [], ['Camlin'], ['OK'], ['Asha'], ['plan'], []], [
        array_column($data['books-by-exam']['exams'], 'name'), array_column($data['shop-by-goal']['classes'], 'name'), $data['shop-by-goal']['courses'], array_column($data['brands']['brands'], 'name'),
        array_column($data['offers']['coupons'], 'code'), array_column($data['reviews']['reviews'], 'author_name'), array_column($data['blog-posts']['posts'], 'slug'), $data['recently-viewed'],
    ]);
    same([['Stationery', 'Test category'], [[], []], []], [array_column($data['shop-by-category']['categories'], 'name'), array_column($data['shop-by-category']['categories'], 'children'), $data['own-cards']]);
    same([[], ['UPSC']], [($goal = SectionData::load([['id' => 'goal'] + Document::section(end($sections))])['goal'])['classes'], array_column($goal['exams'], 'name')]);

    $queries = static fn (): int => (int) Db::one("SHOW SESSION STATUS LIKE 'Com_stmt_execute'")['Value'];
    $count = static function (array $sections) use ($queries): int {
        $before = $queries();
        SectionData::load(array_map(static fn (array $s): array => ['id' => $s['id']] + Document::section($s), $sections));
        return $queries() - $before - 1;
    };
    $one = $count([$section('a', 'products', $rail('category', 'stationery'))]);
    $many = $count(array_map(static fn (int $i): array => $section("r-$i", 'products', $rail('category', 'stationery', ['limit' => $i])), range(1, 20)));
    same($one, $many, 'twenty rails of one source cost as much as one');
});

test('schedules and changes reach the shop although it is cached', static function () use ($get, $publish, $section): void {
    $rail = $section('rail', 'products', ['title' => 'x', 'source' => ['type' => 'new']]);
    $publish(['home' => ['sections' => [$rail]]]);
    $names = static fn (): array => array_column($get('/home')['data']['sections'][0]['data']['products'], 'name');
    same(['Cheap'], $names());
    Db::exec("UPDATE products SET is_new = 0 WHERE name = 'Cheap'");
    same(['Cheap'], $names(), 'cached for a minute');
    CategoryTree::flush();
    same([], $names(), 'saving products clears it');
    $publish(['home' => ['sections' => [$section('gap', 'spacer')]]]);
    same(['gap'], array_column($get('/home')['data']['sections'], 'id'), 'publishing too');
});

test('a visitor who comes while a design is published does not keep the old one alive', static function () use ($get, $publish, $section): void {
    $ids = static fn (): array => array_column($get('/home')['data']['sections'], 'id');
    $publish(['home' => ['sections' => [$section('before', 'spacer')]]]);
    same(['before'], $ids());
    $old = FileCache::get($key = 'content:design:' . Upgrade::SCHEMA);
    $publish(['home' => ['sections' => [$section('after', 'spacer')]]]);
    FileCache::set($key, $old, 600); // The request of this visitor had read the old design just before.
    same(['before'], array_column(Design::home(), 'id'));
    FileCache::forget($key);
    same(['after'], $ids());
});

test('landing pages have an address, a redirect when it changes, and a place in the sitemap', static function () use ($get, $publish, $section): void {
    $page = static fn (string $id, string $slug, array $more = []): array => $more + ['id' => $id, 'slug' => $slug, 'title' => ucfirst($slug), 'sections' => [$section("$id-gap", 'spacer'), $section("$id-off", 'spacer', base: ['hidden' => true])]];
    $publish(['pages' => [$page('a', 'exam-sale', ['seo_title' => 'Exam sale']), $page('b', 'secret', ['noindex' => true]), $page('c', 'draft', ['active' => false])]]);
    $answer = $get('/landing/exam-sale');
    same([200, 'Exam sale', ['a-gap']], [$answer['status'], $answer['data']['seo_title'], array_column($answer['data']['sections'], 'id')]);
    check(str_contains((string) $answer['response']->getHeader('Cache-Control'), 'public'), 'can be cached');
    same([200, 404, 404], [$get('/landing/secret')['status'], $get('/landing/draft')['status'], $get('/landing/nothing')['status']]);
    $paths = static fn (): array => array_values(preg_grep('#^/p/#', array_column($get('/seo/sitemap')['data']['pages'], 'path')));
    same(['/p/exam-sale'], $paths());

    $publish(['pages' => [$page('a', 'exam-week')]]);
    same(['/p/exam-week', 404, ['/p/exam-week']], [$get('/landing/exam-sale')['error']['redirect_to'], $get('/landing/secret')['status'], $paths()]);
    $publish(['pages' => [$page('a', 'exam-sale')]]);
    same([200, '/p/exam-sale'], [$get('/landing/exam-sale')['status'], $get('/landing/exam-week')['error']['redirect_to']], 'and back, without a loop');
});

test('popups are counted, and nothing else is kept', static function () use ($admin, $visitor, $publish): void {
    $publish(['popups' => [['id' => 'welcome', 'name' => 'Welcome', 'title' => 'Hi']]]);
    $event = static fn (string $id, string $event, ?Browser $browser = null): int => ($browser ?? $visitor)->send('POST', "/popups/$id/event", ['event' => $event])['status'];
    same([200, 200, 200, 200], array_map(static fn (string $e): int => $event('welcome', $e), ['view', 'click', 'submit', 'close']));
    same(200, $event('welcome', 'view', new Browser('203.0.113.77')));
    same([404, 422], [$event('unknown', 'view'), $event('welcome', 'hack')]);
    same(['welcome' => ['views' => 2, 'clicks' => 1, 'submits' => 1, 'closes' => 1]], $admin->send('GET', '/admin/design/popup-stats')['data']);
    foreach (range(1, 40) as $i) {
        same(200, $event('welcome', 'view'), 'a visitor never sees an error');
    }
    same(31, $admin->send('GET', '/admin/design/popup-stats')['data']['welcome']['views'], 'one address counts at most 30 times an hour');
    Db::insert('popup_stats', ['popup_id' => 'welcome', 'day' => date('Y-m-d', strtotime('-31 days')), 'views' => 500]);
    same(31, $admin->send('GET', '/admin/design/popup-stats')['data']['welcome']['views'], 'the last 30 days');
});

test('publishing tells search engines which pages changed', static function () use ($publish, $section): void {
    $page = static fn (string $id, bool $noindex): array => ['id' => $id, 'slug' => $id, 'title' => $id, 'noindex' => $noindex, 'sections' => [$section("$id-gap", 'spacer')]];
    Config::override(['app.url' => 'https://gimt.example']);
    Settings::update(['indexnow_key' => 'abcdef1234567890']);
    Db::delete('indexnow_log', ['status' => 'queued']);
    $publish(['pages' => [$page('new-page', false), $page('quiet', true)]]);
    same(['https://gimt.example/', 'https://gimt.example/p/new-page'], Db::column('SELECT url FROM indexnow_log ORDER BY id'));
    Settings::update(['indexnow_key' => '']);
    Config::override(['app.url' => 'http://localhost:3100']);
});

test('answers fit the types of the storefront and the editor', static function () use ($admin, $visitor, $publish, $section): void {
    $publish(['pages' => [['id' => 'typed', 'slug' => 'typed', 'title' => 'Typed', 'sections' => [$section('typed-gap', 'spacer')]]], 'popups' => [['id' => 'typed', 'name' => 'x', 'title' => 'x']]]);
    $admin->send('POST', '/admin/design/blocks', ['name' => 'Typed', 'kind' => 'popup', 'data' => ['name' => 'x', 'title' => 'x']]);
    $revision = $admin->send('GET', '/admin/design')['data']['revision'];
    $live = $admin->send('GET', '/admin/design/versions')['data'][0]['id'];
    $home = Versions::standard()['home']['sections'];
    $rows = [
        [$admin, 'GET', '/admin/design', null, 'D.DesignState'],
        [$admin, 'PUT', '/admin/design', ['doc' => json_decode(Document::encode(Versions::standard()), true), 'revision' => $revision], 'D.DesignSaved'],
        [$admin, 'POST', '/admin/design/publish', ['revision' => $revision + 1], 'D.DesignSaved'],
        [$admin, 'POST', '/admin/design/reset', ['part' => 'home'], 'D.DesignReplaced'],
        [$admin, 'GET', '/admin/design/versions', null, 'D.DesignVersion[]'],
        [$admin, 'GET', "/admin/design/versions/$live", null, 'D.DesignVersionDetail'],
        [$admin, 'GET', '/admin/design/blocks', null, 'D.SavedBlock[]'],
        [$admin, 'GET', '/admin/design/popup-stats', null, 'D.PopupStats'],
        [$admin, 'POST', '/admin/design/resolve', ['sections' => $home], 'Record<string, D.SectionData>'],
        [$visitor, 'GET', '/home', null, 'D.HomeData'],
        [$visitor, 'GET', '/site', null, 'T.SiteBootstrap & { design: D.SiteDesign }'],
        [$visitor, 'GET', '/offers', null, "Pick<D.DesignDoc['offers'], 'title' | 'subtitle' | 'banners'> & { coupons: T.PublicCoupon[]; deals: T.Deal[]; deal_of_day: T.Deal | null }"],
    ];
    $frontend = strtr(dirname(__DIR__, 2), '\\', '/') . '/frontend';
    $code = "import type * as T from '$frontend/src/types/api';\nimport type * as D from '$frontend/src/types/design';\n";
    foreach ($rows as $i => [$browser, $method, $path, $body, $type]) {
        $answer = $browser->send($method, $path, $body);
        same(200, $answer['status'], "$method $path " . json_encode($answer['error']));
        $code .= "// $method $path\nexport const r$i: { data: $type; meta: Record<string, never> } = {$answer['response']->content()};\n";
    }
    $file = Config::storage('design-contract.ts');
    file_put_contents($file, $code);
    exec('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($file) . ' 2>&1', $output, $exit);
    check($exit === 0, implode("\n", array_map(static fn (string $line): string => mb_strimwidth($line, 0, 400, '…'), array_slice($output, 0, 12))));
});
