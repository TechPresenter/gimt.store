<?php
declare(strict_types=1);

require_once __DIR__ . '/support.php';

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Seo\Meta;
use Gimt\Seo\Misses;
use Gimt\Seo\Patterns;
use Gimt\Seo\Robots;
use Gimt\Seo\SeoSettings;
use Gimt\Seo\TextWidth;

$robots = static fn (array $rules, array $bots = []): array => ['rules' => array_map(static fn (array $r): array => array_combine(['agent', 'type', 'path'], $r), $rules), 'blocked_bots' => $bots];

test('a pattern drops optional parts without a value, and from the end when it is too wide', static function (): void {
    $pattern = '{name}[ by {author}][ | {store}]';
    same('Indian Polity by M. Laxmikanth | GIMT.Store', Patterns::title($pattern, ['name' => 'Indian Polity', 'author' => 'M. Laxmikanth', 'store' => 'GIMT.Store']));
    same('Indian Polity | GIMT.Store', Patterns::title($pattern, ['name' => 'Indian Polity', 'author' => '', 'store' => 'GIMT.Store']));
    $long = 'A Complete Course in Certificate Level Mathematics for Class';
    same($long, Patterns::title($pattern, ['name' => $long, 'author' => 'R. D. Sharma and others', 'store' => 'GIMT.Store']));
    check(TextWidth::title('WWWWWWWWWW') > 2 * TextWidth::title('iiiiiiiiii'), 'letters have different widths');
});

test('descriptions are plain text, cut between words', static function (): void {
    same('Fish & chips for all', Patterns::excerpt('<p>Fish &amp; chips</p><p>for all</p>'));
    $text = Patterns::description('{summary}', ['summary' => str_repeat('Practice papers with answers. ', 20)]);
    check(mb_strlen($text) <= 160 && str_ends_with($text, '…'), $text);
    $wide = Patterns::description('{summary}', ['summary' => str_repeat('WOMEN AND MONEY ', 10)]);
    check(TextWidth::description($wide) <= TextWidth::DESCRIPTION_MAX && str_ends_with($wide, ' MONEY…'), $wide);
});

test('patterns with unknown variables, broken brackets or without the name are refused', static function (): void {
    foreach (['{name} {colour}', '{name', '{name} [by [{author}]]', 'Buy books[ {name}]'] as $bad) {
        throws('validation_failed', static fn () => Patterns::check('product', $bad, 'product.title'));
    }
    Patterns::check('product', '{name}[ ({isbn})] at {store}', 'product.title');
    throws('validation_failed', static fn () => Patterns::check('category', '{name} {isbn}', 'category.title'));
});

test('override wins over own text, own text over the pattern; unknown pages decide themselves', static function (): void {
    $id = makeProduct(['name' => 'NCERT Physics', 'slug' => 'ncert-physics', 'description' => '<p>Textbook for class 11.</p>']);
    $title = static fn (): ?string => Meta::forPath('/product/ncert-physics')['title'];
    $store = Gimt\Support\Settings::get('store_name');
    same("NCERT Physics | $store", $title(), 'pattern');
    same('Textbook for class 11.', Meta::forPath('/product/ncert-physics')['description']);

    SeoSettings::save('patterns', ['product' => ['title' => 'Buy {name}', 'description' => '{name}: {summary}']] + SeoSettings::get('patterns'));
    same('Buy NCERT Physics', $title(), 'new pattern');

    Db::update('products', ['seo_title' => 'Physics for class 11'], ['id' => $id]);
    same("Physics for class 11 | $store", $title(), 'own text');

    Db::insert('seo_overrides', ['path' => '/product/ncert-physics', 'title' => 'The override', 'noindex' => 1]);
    same(['The override', true], [$title(), Meta::forPath('/product/ncert-physics')['noindex']], 'override');

    same(['title' => null, 'description' => null, 'image' => null, 'noindex' => false], Meta::forPath('/no/such/page'));
    same(null, Meta::forPath('/shop')['title'], 'a page without a record keeps its own title');
});

test('hidden pages leave the sitemap', static function (): void {
    FileCache::flush();
    $paths = array_column(array_merge(...array_values(Gimt\Store\Seo\Sitemap::data())), 'path');
    check(!in_array('/product/ncert-physics', $paths, true), 'hidden by an override');
    check(in_array('/', $paths, true) && in_array('/shop', $paths, true), 'pages without a record are listed');
});

test('robots.txt keeps private pages out and refuses rules that hide the shop', static function () use ($robots): void {
    $text = Robots::text($robots([]));
    foreach (['/' => true, '/product/x' => true, '/admin/orders' => false, '/cart' => false, '/api/v1/home' => false, '/api/v1/products/x/sample' => true] as $path => $expected) {
        same($expected, Robots::allowed($text, 'Googlebot', $path), $path);
    }
    foreach ([['*', 'disallow', '/'], ['*', 'disallow', '/product'], ['*', 'disallow', '/*'], ['Googlebot', 'disallow', '/category/'], ['*', 'disallow', '/_next/'], ['Bingbot', 'disallow', '/sitemap'], ['*', 'disallow', '*/name$'], ['x y', 'disallow', '/tmp'], ['*', 'disallow', 'tmp']] as $rule) {
        throws('validation_failed', static fn () => Robots::check($robots([$rule])));
    }
    $good = $robots([['*', 'disallow', '/search?q='], ['Bingbot', 'disallow', '/print/']], ['GPTBot']);
    Robots::check($good);
    $text = Robots::text($good);
    same([false, false, true, false, true], [
        Robots::allowed($text, 'Bingbot', '/print/x'), Robots::allowed($text, 'Bingbot', '/admin'), Robots::allowed($text, 'Googlebot', '/print/x'), Robots::allowed($text, 'GPTBot', '/product/x'), Robots::allowed($text, 'OAI-SearchBot', '/product/x'),
    ]);
});

test('robots.txt of other shops is read as Google documents it', static function (): void {
    $text = "User-agent: *\nDisallow: /a\nAllow: /a/b\nDisallow: /*.pdf$\n\nUser-agent: Foo\nUser-agent: Googlebot\nDisallow: /only # comment\n";
    same([true, true, false], [Robots::allowed($text, 'Googlebot', '/a'), Robots::allowed($text, 'Bingbot', '/a/b/c'), Robots::allowed($text, 'Bingbot', '/a/c')]);
    same([false, true, false], [Robots::allowed($text, 'Bingbot', '/x.pdf'), Robots::allowed($text, 'Bingbot', '/x.pdf?y'), Robots::allowed($text, 'Googlebot', '/only/x')]);
    foreach ([['/a$', '/a', false], ['/a$', '/ab', true], ['/a*c$', '/abc', false], ['/a*c$', '/abcd', true], ['/a*c$', '/ac', false], ['/ab*b$', '/ab', true], ['/*b*', '/ab', false], ['*', '/x', false], ['/a*$', '/abc', false], ['/x?y=*&z', '/x?y=1&z=2', false]] as [$pattern, $path, $isAllowed]) {
        same($isAllowed, Robots::allowed("User-agent: *\nDisallow: $pattern\n", 'Googlebot', $path), "$pattern $path");
    }
    same([true, false], [Robots::allowed("User-agent: Google\nDisallow: /a\nUser-agent: Googlebot\nDisallow: /b\n", 'Googlebot', '/a'), Robots::allowed("User-agent: 007\nDisallow: /\n", '007bot', '/a')], 'the longest name counts');
});

test('a hostile robots.txt costs no time', static function (): void {
    $text = "User-agent: *\nDisallow: /" . str_repeat('*a', 20000) . "b\n" . str_repeat("User-agent: x\n", 20000) . str_repeat("Disallow: /*a*a*a*a*a*a*b\n", 5000);
    $start = hrtime(true);
    same(true, Robots::allowed($text, 'Googlebot', '/' . str_repeat('a', 2000)));
    check((hrtime(true) - $start) / 1e9 < 2, 'seconds: ' . (hrtime(true) - $start) / 1e9);
});

test('misses: noise and personal data stay out, bots cannot fill the table', static function (): void {
    Misses::record('/old-page/?email=a@b.in', 'https://example.org/links?user=7');
    Misses::record('/old-page', 'javascript:alert(1)');
    foreach (['/wp-login.php', '/.env', '/x/../../etc/passwd', '/a%00b', '/<script>', '/' . str_repeat('a', 300), '/_next/static/x.js'] as $noise) {
        Misses::record($noise, null);
    }
    same([['path' => '/old-page', 'hits' => 2, 'referrer' => 'https://example.org/links']], Db::all('SELECT path, hits, referrer FROM seo_misses'));

    $browser = new Browser('203.0.113.77');
    for ($i = 0; $i < 30; $i++) {
        same(200, $browser->send('POST', '/seo/misses', ['path' => "/scan-$i", 'referrer' => ''])['status']);
    }
    same(20, Db::value("SELECT COUNT(*) FROM seo_misses WHERE path LIKE '/scan-%'"), 'one address');
    for ($i = 0; $i < 200; $i++) {
        Misses::record("/other-$i", null);
    }
    check(Db::value('SELECT COUNT(*) FROM seo_misses') <= 125, 'all addresses together');
});

test('a miss suggests the page that was meant', static function (): void {
    makeProduct(['name' => 'Lucent General Knowledge', 'slug' => 'lucent-general-knowledge']);
    FileCache::flush();
    $found = Misses::suggestions(['/product/lucent-general-knowlege', '/books/general-knowledge-lucent.html', '/zzzz-qqqq']);
    same('/product/lucent-general-knowledge', $found['/product/lucent-general-knowlege']['path']);
    same('/product/lucent-general-knowledge', $found['/books/general-knowledge-lucent.html']['path']);
    same(null, $found['/zzzz-qqqq']);
});
