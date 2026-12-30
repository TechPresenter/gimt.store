<?php
declare(strict_types=1);

use Gimt\Admin\Common\MediaPath;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Settings;

require_once __DIR__ . '/admin_ops_fixtures.php';

$admin = signIn('super_admin');
$fields = static fn (array $answer): array => array_keys($answer['error']['fields'] ?? []);

test('pages are sanitised and store pages keep their address', static function () use ($admin, $fields): void {
    $page = $admin->send('POST', '/admin/cms/pages', ['slug' => 'about', 'title' => 'About', 'body' => '<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:x">y</a>', 'is_active' => true]);
    same([201, '<p>Hi</p>y'], [$page['status'], $page['data']['body']]);
    $id = $page['data']['id'];
    same('<p>Hi</p>y', $admin->send('GET', '/pages/about')['data']['body']);
    same(['slug'], $fields($admin->send('PUT', "/admin/cms/pages/$id", ['slug' => 'about-us', 'title' => 'About', 'body' => 'x'])));
    same(409, $admin->send('DELETE', "/admin/cms/pages/$id")['status']);
    same(['slug'], $fields($admin->send('POST', '/admin/cms/pages', ['slug' => 'about', 'title' => 'About', 'body' => 'x'])));
    same(['body'], $fields($admin->send('POST', '/admin/cms/pages', ['title' => 'Empty', 'body' => '<script>x</script>'])));
    same('summer-reading', $admin->send('POST', '/admin/cms/pages', ['title' => 'Summer reading', 'body' => 'x'])['data']['slug']);
});

test('texts take pictures of the shop only', static function () use ($admin, $fields): void {
    $category = Db::insert('categories', ['name' => 'Books', 'slug' => 'books']);
    $save = static fn (string $image): array => array_map(static fn (array $call): array => $fields($admin->send('POST', $call[0], $call[1])), [
        ['/admin/cms/pages', ['title' => 'P', 'body' => "<p>x</p>$image"]],
        ['/admin/cms/posts', ['title' => 'A', 'body' => $image, 'status' => 'draft']],
        ['/admin/cms/faqs', ['topic' => 'T', 'question' => 'Q', 'answer' => "x$image"]],
        ['/admin/categories', ['name' => 'C', 'seo_content' => "<p>x</p>$image"]],
        ['/admin/products', ['type' => 'physical', 'name' => 'Pen', 'sku' => 'PIC-1', 'category_id' => $category, 'mrp' => 10, 'price' => 10, 'weight_grams' => 10, 'description' => $image]],
    ]);
    same([['body'], ['body'], ['answer'], ['seo_content'], ['description']], $save('<img src="https://supplier.example/a.png">'));
    same([], array_merge(...$save('<img src="products/a.webp">')));
    $url = Config::str('app.url');
    Config::override(['app.url' => 'https://shop.example']);
    same([null, false], [MediaPath::htmlProblem('<img src="https://shop.example/media/a.webp">'), MediaPath::htmlProblem('<img src="https://shop.example.evil/a.webp">') === null]);
    Config::override(['app.url' => $url]);
});

test('a published article that moves leaves a redirect', static function () use ($admin): void {
    $post = ['title' => 'UPSC plan', 'body' => '<h1>Plan</h1>', 'cover' => 'blog/a.webp', 'status' => 'draft'];
    $draft = $admin->send('POST', '/admin/cms/posts', $post)['data'];
    same(['upsc-plan', null, '<h2>Plan</h2>', 'draft'], [$draft['slug'], $draft['published_at'], $draft['body'], $draft['status']]);
    same(404, $admin->send('GET', '/blog/upsc-plan')['status']);
    $live = $admin->send('PUT', "/admin/cms/posts/{$draft['id']}", ['status' => 'published'] + $post)['data'];
    check($live['published_at'] !== null, 'publishing sets the date');
    same(200, $admin->send('GET', '/blog/upsc-plan')['status']);
    $admin->send('PUT', "/admin/cms/posts/{$draft['id']}", ['status' => 'published', 'slug' => 'upsc-2027'] + $post);
    same('/blog/upsc-2027', $admin->send('GET', '/blog/upsc-plan')['error']['redirect_to']);
    same($live['published_at'], $admin->send('GET', '/admin/cms/posts?q=upsc')['data'][0]['published_at'], 'the date stays');
    same(422, $admin->send('POST', '/admin/cms/posts', ['cover' => '../../etc/passwd.png'] + $post)['status']);
});

test('questions can be added, changed and removed', static function () use ($admin): void {
    $faq = ['topic' => 'Orders', 'question' => 'Where is my order?', 'answer' => 'Open <b>My orders</b>.<iframe src="x"></iframe>', 'sort_order' => 3, 'is_active' => true];
    $id = $admin->send('POST', '/admin/cms/faqs', $faq)['data']['id'];
    same('Open <strong>My orders</strong>.', $admin->send('GET', '/faqs')['data'][0]['items'][0]['answer']);
    same(false, $admin->send('PUT', "/admin/cms/faqs/$id", ['is_active' => false] + $faq)['data']['is_active']);
    same([], $admin->send('GET', '/faqs')['data']);
    same(200, $admin->send('DELETE', "/admin/cms/faqs/$id")['status']);
});

test('redirects refuse loops and chains', static function () use ($admin, $fields): void {
    $add = static fn (string $from, string $to, array $more = []): array => $admin->send('POST', '/admin/seo/redirects', ['from_path' => $from, 'to_path' => $to] + $more);
    $first = $add('/old/', '/new?ref=1#top', ['code' => 308]);
    same([201, '/old', '/new?ref=1#top', 308], [$first['status'], $first['data']['from_path'], $first['data']['to_path'], $first['data']['code']]);
    same([['to_path'], ['to_path'], ['from_path'], ['from_path'], ['from_path'], ['to_path'], ['from_path'], ['code']], [
        $fields($add('/loop', '/LOOP?x=1')), $fields($add('/older', '/old')), $fields($add('/new', '/newest')), $fields($add('/old', '/else')),
        $fields($add('/', '/home')), $fields($add('/x', 'https://evil.example/')), $fields($add('/admin/orders', '/x')), $fields($add('/y', '/z', ['code' => 200])),
    ]);
    same(['to_path'], $fields($admin->send('PUT', "/admin/seo/redirects/{$first['data']['id']}", ['from_path' => '/old', 'to_path' => '/old'])));
    same(200, $admin->send('PUT', "/admin/seo/redirects/{$first['data']['id']}", ['from_path' => '/old', 'to_path' => '/newest'])['status']);
    same(['to' => '/newest', 'code' => 301], $admin->send('GET', '/seo/redirect?path=/old')['data']);
});

test('SEO settings per path and the health report', static function () use ($admin, $fields): void {
    $saved = $admin->send('POST', '/admin/seo/overrides', ['path' => '/offers/', 'title' => 'Offers', 'noindex' => true]);
    same([201, '/offers', true], [$saved['status'], $saved['data']['path'], $saved['data']['noindex']]);
    same(['path'], $fields($admin->send('POST', '/admin/seo/overrides', ['path' => '/offers'])));
    same(['path'], $fields($admin->send('POST', '/admin/seo/overrides', ['path' => '/shop?page=2'])));
    $before = $admin->send('GET', '/admin/seo/health')['data'];
    $id = makeProduct(['name' => str_repeat('Long title ', 8), 'is_book' => 1, 'sold_count' => 99_999]);
    $after = $admin->send('GET', '/admin/seo/health')['data'];
    foreach (['products_missing_description', 'products_missing_image', 'products_missing_isbn', 'products_long_title'] as $name) {
        same($before[$name] + 1, $after[$name], $name);
    }
    same([$id, ['No description', 'No image', 'No ISBN', 'Title longer than 70 characters']], [$after['issues'][0]['product_id'], $after['issues'][0]['problems']]);
});

test('IndexNow queues pages of this store only', static function () use ($admin, $fields): void {
    same(409, $admin->send('POST', '/admin/seo/indexnow')['status'], 'off on a local address');
    Config::override(['app.url' => 'https://gimt.example']);
    Settings::update(['indexnow_key' => 'abcdef1234567890']);
    Db::delete('indexnow_log', ['status' => 'queued']);
    same(['queued' => 2], $admin->send('POST', '/admin/seo/indexnow', ['urls' => ['/offers', 'https://gimt.example/blog', '/offers/']])['data']);
    same(['https://gimt.example/offers', 'https://gimt.example/blog'], Db::column('SELECT url FROM indexnow_log ORDER BY id'));
    same(['urls.0'], $fields($admin->send('POST', '/admin/seo/indexnow', ['urls' => ['https://other.example/x']])));
    $post = $admin->send('GET', '/admin/cms/posts')['data'][0];
    $admin->send('PUT', "/admin/cms/posts/{$post['id']}", $post);
    check(Db::value("SELECT COUNT(*) FROM indexnow_log WHERE url LIKE '%/blog/upsc-2027'") === 1, 'saving an article queues it');
    check($admin->send('POST', '/admin/seo/indexnow')['data']['queued'] > 1, 'everything changed this week');
    Settings::update(['indexnow_key' => '']);
    Config::override(['app.url' => 'http://localhost:3100']);
});

test('settings are checked one by one and never carry secrets', static function () use ($admin, $fields): void {
    $settings = $admin->send('GET', '/admin/settings')['data'];
    $flat = strtolower(json_encode($settings));
    foreach (['secret', 'password', 'app_id', 'smtp_pass', 'meili_key'] as $word) {
        check(!str_contains($flat, $word), "settings mention $word");
    }
    same($settings, $admin->send('PUT', '/admin/settings', $settings)['data'], 'sending everything back changes nothing');
    $put = static fn (array $body): array => $admin->send('PUT', '/admin/settings', $body);
    same([['cashfree_secret'], ['seller.bank'], ['analytics.ga4_id'], ['cod_max_order'], ['cod_fee'], ['support_email'], ['indexnow_key'], ['return_window_days']], [
        $fields($put(['cashfree_secret' => 'x'])), $fields($put(['seller' => ['bank' => 'x']])), $fields($put(['analytics' => ['ga4_id' => '"><script>']])),
        $fields($put(['cod_min_order' => 500, 'cod_max_order' => 100])), $fields($put(['cod_fee' => -1])), $fields($put(['support_email' => 'nope'])),
        $fields($put(['indexnow_key' => '../x'])), $fields($put(['return_window_days' => 400])),
    ]);
    $saved = $put(['cod_fee' => 40, 'seller' => ['state' => 'Haryana'], 'analytics' => ['ga4_id' => 'G-ABC1234']])['data'];
    same([40, 'Haryana', 'G-ABC1234', $settings['seller']['name']], [$saved['cod_fee'], $saved['seller']['state'], $saved['analytics']['ga4_id'], $saved['seller']['name']]);
    same('G-ABC1234', $admin->send('GET', '/site')['data']['settings']['analytics']['ga4_id']);
    same('Changed settings: analytics, cod_fee, seller', Db::value("SELECT summary FROM audit_logs WHERE action = 'settings.update' ORDER BY id DESC LIMIT 1"));
});

test('search index and test e-mail work from the settings page', static function () use ($admin): void {
    same(Db::value('SELECT COUNT(*) FROM products'), $admin->send('POST', '/admin/settings/search-reindex')['data']['documents']);
    $before = count(glob(Config::storage('logs/mail') . '/*.html'));
    same(200, $admin->send('POST', '/admin/settings/test-email', ['email' => 'owner@ops.test'])['status']);
    same($before + 1, count(glob(Config::storage('logs/mail') . '/*.html')));
});
