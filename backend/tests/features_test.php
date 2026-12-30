<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Email\Flows\Occasion;
use Gimt\Seo\Llms;
use Gimt\Seo\StructuredData;
use Gimt\Store\Seo\Sitemap;
use Gimt\Support\Auth;
use Gimt\Support\CategoryTree;
use Gimt\Support\Features;
use Gimt\Support\Integrations;
use Gimt\Support\Settings;

require_once __DIR__ . '/admin_ops_fixtures.php';
require_once __DIR__ . '/commerce_support.php';

/** A shop with everything on. */
function openShop(array $settings = []): FakeGateway
{
    Db::exec('DELETE FROM feature_changes');
    Db::exec('DELETE FROM feature_switches');
    Db::exec('DELETE FROM integrations');
    Integrations::flush();
    CategoryTree::flush();
    FileCache::flush('content');
    return shop($settings);
}

/** A customer who can sign in with "Password-1". @return string the e-mail address */
function customer(): string
{
    static $n = 0;
    $email = 'customer-' . ++$n . '@features.test';
    Db::insert('users', ['name' => "Customer $n", 'email' => $email, 'phone' => '9876543210', 'password_hash' => Auth::hash('Password-1'), 'role' => 'customer']);
    return $email;
}

test('features: the list is complete and consistent', static function (): void {
    $config = Features::config();
    $all = Features::all();
    check(count($all) >= 45, 'there is a switch for every function');
    foreach ($all as $key => $feature) {
        check(preg_match('/^[a-z_]{2,40}$/', $key) === 1 && $feature['label'] !== '' && str_ends_with($feature['when_off'], '.'), "$key has a name and says what happens");
        foreach ($feature['requires'] as $needed) {
            check(isset($all[$needed]) && !in_array($key, $all[$needed]['requires'], true), "$key requires an existing switch");
        }
        if ($feature['affects'] !== null) {
            check(is_int(Db::value($feature['affects'][0])), "$key can count what is at stake");
        }
        same(true, Features::on($key) || $feature['managed'] !== null, "$key is on in a new shop");
    }
    foreach ($config['presets'] as [, , $changes]) {
        same([], array_diff(array_keys($changes), ['*', ...array_keys($all)]));
    }
    same([], array_diff($config['paths'], array_keys($all)));
    // The storefront has the same list of addresses.
    preg_match_all("#^  '(/[a-z/-]+)': '([a-z_]+)',$#m", file_get_contents(Config::root('../frontend/src/lib/design/features.ts')), $found);
    same($config['paths'], array_combine($found[1], $found[2]));
});

test('features: everything is on until somebody changes it, and visitors get only the exceptions', static function (): void {
    openShop();
    $visitor = new Browser();
    same([], array_diff_key($visitor->send('GET', '/site')['data']['features'], ['whatsapp_updates' => 1]));
    same(null, $visitor->send('GET', '/site')['data']['maintenance']);
    features(['reviews' => false, 'filters' => 'desktop_tablet', 'coupons' => 'all']);
    $features = $visitor->send('GET', '/site')['data']['features'];
    same([false, false, 'desktop_tablet', false], [$features['reviews'], $features['review_writing'], $features['filters'], isset($features['coupons'])]);
    features(['reviews' => true]);
    check(!isset($visitor->send('GET', '/site')['data']['features']['review_writing']), 'what needs a function comes back with it');
});

test('features: roles, confirmation, history and undo', static function (): void {
    openShop();
    same(401, (new Browser())->send('GET', '/admin/features')['status']);
    foreach (['catalog', 'orders', 'accounts', 'support'] as $role) {
        same(403, signIn($role)->send('GET', '/admin/features')['status'], $role);
    }
    $manager = signIn('manager');
    $center = $manager->send('GET', '/admin/features')['data'];
    same(count(Features::all()), array_sum(array_map(static fn (array $group): int => count($group['features']), $center['groups'])));
    $of = static fn (array $center, string $key): array => array_column(array_merge(...array_column($center['groups'], 'features')), null, 'key')[$key];
    same([true, true, null], [$center['can_edit'], $of($center, 'blog')['on'], $of($center, 'blog')['changed_at']]);
    check($of($center, 'shop_open')['locked'] !== null && $of($center, 'cod')['locked'] !== null && $of($center, 'blog')['locked'] === null, 'only a Super Admin closes the shop');

    $put = static fn (Browser $who, array $changes, array $confirm = []): array => $who->send('PUT', '/admin/features', ['changes' => $changes, 'confirm' => $confirm]);
    same(422, $put($manager, ['blog' => ['on' => false]])['status'], 'a critical switch has to be confirmed');
    same(true, Features::on('blog'));
    foreach ([['nothing' => ['on' => false]], ['blog' => ['on' => 'no']], ['blog' => ['devices' => 'phone']], ['filters' => ['devices' => 'watch']]] as $wrong) {
        same(422, $put($manager, $wrong, ['blog'])['status'], json_encode($wrong));
    }
    foreach (['shop_open', 'cod'] as $key) {
        same(403, $put($manager, [$key => ['on' => false]], [$key])['status'], $key);
    }
    $answer = $put($manager, ['blog' => ['on' => false], 'filters' => ['devices' => 'desktop'], 'sorting' => ['on' => true]], ['blog']);
    same(200, $answer['status']);
    same([false, 'desktop', 'Manager'], [$of($answer['data'], 'blog')['on'], $of($answer['data'], 'filters')['devices'], explode(' ', $of($answer['data'], 'blog')['changed_by'])[0]]);
    same(404, (new Browser())->send('GET', '/blog')['status']);
    same(1, Db::value("SELECT COUNT(*) FROM audit_logs WHERE action = 'features.update'"));

    [$change] = $manager->send('GET', '/admin/features/history')['data'];
    same([['blog', 'Blog', true, false, null], ['filters', 'Filters in lists', true, true, ['from' => 'all', 'to' => 'desktop']]], array_map(
        static fn (array $row): array => [$row['key'], $row['label'], $row['from'], $row['to'], $row['devices'] ?? null],
        $change['changes'],
    ));
    same(true, $change['can_undo']);
    same(200, $manager->send('POST', "/admin/features/history/{$change['id']}/undo")['status']);
    same([true, 'all'], [Features::on('blog'), Features::state('filters')['devices']]);
    same(409, $manager->send('POST', "/admin/features/history/{$change['id']}/undo")['status'], 'a second undo has nothing left to do');
    same([true, false], array_column($manager->send('GET', '/admin/features/history')['data'], 'can_undo'));
    same(200, $put($manager, ['blog' => ['on' => true]])['status']);
    same(2, Db::value('SELECT COUNT(*) FROM feature_changes'), 'a change that changes nothing leaves no trace');
});

test('features: the ready-made sets work, and none of them opens or closes the shop or its sign-in', static function (): void {
    openShop();
    features(['shop_open' => false, 'sign_in' => false]);
    $admin = signIn('super_admin');
    foreach ($admin->send('GET', '/admin/features')['data']['presets'] as $preset) {
        same([], array_intersect(['shop_open', 'sign_in'], array_keys($preset['changes'])), $preset['key']);
        $off = array_keys(array_filter($preset['changes'], static fn (bool $on): bool => !$on));
        same(200, $admin->send('PUT', '/admin/features', ['changes' => array_map(static fn (bool $on): array => ['on' => $on], $preset['changes']), 'confirm' => $off])['status'], $preset['key']);
        foreach ($preset['changes'] as $key => $on) {
            same($on, Features::state($key)['on'], "{$preset['key']}: $key");
        }
    }
});

test('features: a closed shop shows its notice, refuses visitors and lets staff try things', static function (): void {
    openShop();
    $id = makeProduct();
    $admin = signIn('super_admin');
    $answer = $admin->send('PUT', '/admin/features', ['changes' => ['shop_open' => ['on' => false]], 'confirm' => ['shop_open'], 'maintenance' => ['title' => 'Stock-taking', 'text' => 'Back tomorrow.', 'until' => '2030-01-02T09:00']]);
    same(200, $answer['status']);
    same('Stock-taking', $answer['data']['maintenance']['title']);
    $visitor = new Browser();
    $site = $visitor->send('GET', '/site')['data'];
    same([false, 'Stock-taking', 'Back tomorrow.', '2030-01-02T09:00:00+05:30'], [$site['features']['shop_open'], $site['maintenance']['title'], $site['maintenance']['text'], $site['maintenance']['until']]);
    same(200, $visitor->send('GET', '/products')['status'], 'pages keep working for staff who look at the shop');
    $refused = $visitor->send('POST', '/cart/items', ['product_id' => $id, 'qty' => 1]);
    same([503, 'maintenance'], [$refused['status'], $refused['error']['code']]);
    same(503, $visitor->send('POST', '/newsletter', ['email' => 'someone@example.com'])['status']);
    same(503, $admin->send('POST', '/cart/items', ['product_id' => $id, 'qty' => 1])['status'], 'the cookie of the panel never leaves the panel');
    // What /admin/shop-look of the storefront does after a click on “Look at the shop”.
    $admin->cookies['gimt_look'] = $admin->send('POST', '/admin/shop-pass', ['look' => true])['data']['pass'];
    same(200, $admin->send('POST', '/cart/items', ['product_id' => $id, 'qty' => 1])['status']);
    $visitor->cookies['gimt_look'] = (time() + 500) . strstr($admin->cookies['gimt_look'], '.');
    same(503, $visitor->send('POST', '/cart/items', ['product_id' => $id, 'qty' => 1])['status']);
    same(403, signIn('manager')->send('PUT', '/admin/features', ['maintenance' => ['title' => 'x']])['status']);

    $login = ['email' => customer(), 'password' => 'Password-1'];
    $refused = $visitor->send('POST', '/auth/login', $login);
    same([503, 'maintenance', []], [$refused['status'], $refused['error']['code'], array_diff_key($visitor->cookies, ['gimt_look' => 1])], 'customers wait outside');
    same(200, $admin->send('POST', '/auth/login', $login)['status'], 'staff who look at the shop can try it with an account');
});

test('features: without sign-in nobody comes in or opens an account, and whoever is in stays', static function (): void {
    openShop();
    Db::exec("DELETE FROM sessions WHERE scope = 'store'");
    $email = customer();
    $login = static fn (Browser $browser, string $password = 'Password-1'): array => $browser->send('POST', '/auth/login', ['email' => $email, 'password' => $password]);
    $inside = new Browser();
    same(200, $login($inside)['status']);
    same(200, $login(new Browser())['status']);

    $admin = signIn('super_admin');
    $put = static fn (Browser $who, bool $on, array $confirm = []): array => $who->send('PUT', '/admin/features', ['changes' => ['sign_in' => ['on' => $on]], 'confirm' => $confirm]);
    $of = static fn (array $answer): array => array_column(array_merge(...array_column($answer['data']['groups'], 'features')), null, 'key')['sign_in'];
    same([403, 422], [$put(signIn('manager'), false, ['sign_in'])['status'], $put($admin, false)['status']], 'for Super Admins, and only when confirmed');
    same('1 customer is signed in now', $of($admin->send('GET', '/admin/features'))['affects'], 'people, not their devices');
    $answer = $put($admin, false, ['sign_in']);
    same([200, false], [$answer['status'], $of($answer)['on']]);

    $visitor = new Browser('203.0.113.77');
    foreach (['Password-1', 'wrong'] as $password) {
        $refused = $login($visitor, $password);
        same([403, 'feature_off', 'Signing in is closed for the moment. Please try again later.'], [$refused['status'], $refused['error']['code'], $refused['error']['message']], $password);
    }
    same([], $visitor->cookies);
    $new = ['name' => 'New Person', 'email' => 'new-person@example.com', 'phone' => '9876543210', 'password' => 'Password-1'];
    same([403, 'feature_off'], [($r = $visitor->send('POST', '/auth/register', $new))['status'], $r['error']['code']]);
    same([false, false], array_values(array_intersect_key($visitor->send('GET', '/site')['data']['features'], ['sign_in' => 1, 'registration' => 1])), 'the shop knows both');
    same(true, Features::state('registration')['on'], 'its own switch was not touched');
    same($email, $inside->send('GET', '/auth/me')['data']['user']['email']);
    same(200, $inside->send('PATCH', '/account', ['name' => 'Still Here'])['status']);

    same(200, $visitor->send('POST', '/auth/forgot-password', ['email' => $email])['status']);
    $token = Auth::issueToken(Db::value('SELECT id FROM users WHERE email = ?', [$email]), 'password_reset', 600);
    same(200, $visitor->send('POST', '/auth/reset-password', ['token' => $token, 'password' => 'Password-2'])['status'], 'a new password can still be chosen');

    $member = Db::insert('users', ['name' => 'Team Member', 'email' => 'team@example.com', 'password_hash' => Auth::hash('Password-1'), 'role' => 'manager']);
    $panel = new Browser();
    same([200, $member], [($r = $panel->send('POST', '/admin/login', ['email' => 'team@example.com', 'password' => 'Password-1']))['status'], $r['data']['user']['id']], 'the panel is not affected');

    same(200, $put($admin, true)['status']);
    $undo = '/admin/features/history/' . Db::value('SELECT MAX(id) FROM feature_changes') . '/undo';
    same(403, signIn('manager')->send('POST', $undo, ['confirm' => ['sign_in']])['status'], 'an undo is no way around the rights');
    same(200, $login($visitor, 'Password-2')['status']);
    same(201, (new Browser())->send('POST', '/auth/register', $new)['status'], 'comes back with it');
});

test('features: a catalogue takes no orders, but orders already placed go on', static function (): void {
    openShop();
    $id = makeProduct(['stock_qty' => 5]);
    $buyer = new Shopper();
    $number = $buyer->order([$id => 1])['order_number'];
    features(['buying' => false]);
    foreach ([['POST', '/cart/items', ['product_id' => $id, 'qty' => 1]], ['POST', '/checkout/quote', []], ['POST', '/checkout', []], ['POST', '/cart/coupon', ['code' => 'X']], ['POST', "/account/orders/$number/reorder", []]] as [$method, $path, $body]) {
        $answer = $buyer->send($method, $path, $body);
        same([403, 'feature_off'], [$answer['status'], $answer['error']['code']], $path);
    }
    same(200, $buyer->send('GET', "/account/orders/$number")['status']);
    check(!in_array($buyer->send('POST', "/orders/$number/pay")['status'], [403, 404, 503], true), 'an open order can still be paid');
    same(404, $buyer->send('GET', '/feeds/google.xml')['status']);
    same(null, StructuredData::all()['policies']);
});

test('features: an unpaid order says why it cannot be paid', static function (): void {
    openShop();
    Integrations::save('cashfree', ['app_id' => 'TEST1', 'mode' => 'sandbox'], ['secret_key' => 'secret-secret'], true);
    $buyer = new Shopper();
    $number = $buyer->order([makeProduct() => 1])['order_number'];
    $order = static fn (): array => array_intersect_key($buyer->send('GET', "/account/orders/$number")['data'], ['can_pay' => 1, 'pay_problem' => 1]);
    same(['can_pay' => true, 'pay_problem' => null], $order());
    Integrations::toggle('cashfree', false);
    same(['can_pay' => false, 'pay_problem' => 'unavailable'], $order());
    Integrations::toggle('cashfree', true);
    Db::exec('UPDATE orders SET expires_at = NOW() - INTERVAL 1 MINUTE WHERE order_number = ?', [$number]);
    same(['can_pay' => false, 'pay_problem' => 'expired'], $order());
});

test('features: pages, forms and lists of a function that is off are gone', static function (): void {
    openShop();
    $id = makeProduct();
    $slug = Db::value('SELECT slug FROM products WHERE id = ?', [$id]);
    $off = array_fill_keys(['offers', 'blog', 'help', 'brands', 'authors', 'collections', 'search', 'reviews', 'order_tracking', 'wishlist', 'contact_form', 'newsletter', 'bulk_orders', 'vendor_applications', 'registration', 'google_feed', 'related_products', 'bought_together', 'exams'], false);
    features($off);
    $visitor = new Browser();
    foreach (['/offers', '/blog', '/blog/x', '/faqs', '/brands', '/brands/x', '/authors', '/authors/x', '/collections/x', '/products?q=book', '/search/suggest?q=book', "/products/$slug/reviews", "/products/$slug/sample", '/feeds/google.xml'] as $path) {
        same(404, $visitor->send('GET', $path)['status'], $path);
    }
    foreach (["/products/$slug/related", "/products/$slug/bought-together", '/collections', '/terms?type=exam'] as $path) {
        same([200, []], [$visitor->send('GET', $path)['status'], $visitor->send('GET', $path)['data']], $path);
    }
    foreach (['/newsletter', '/contact', '/bulk-quotes', '/vendors/apply', '/auth/register', '/orders/track'] as $path) {
        same([403, 'feature_off'], [$visitor->send('POST', $path, [])['status'], $visitor->send('POST', $path, [])['error']['code']], $path);
    }
    check($visitor->send('POST', '/newsletter/unsubscribe', [])['status'] !== 403, 'people can always leave the newsletter');
    $customer = signIn('customer', 'store');
    same(403, $customer->send('PUT', "/wishlist/$id")['status']);
    same(404, $customer->send('GET', '/wishlist')['status']);
    same(403, $customer->send('POST', "/products/$slug/reviews", [])['status']);

    $paths = array_column(array_merge(...array_values(Sitemap::data())), 'path');
    same([], array_intersect($paths, ['/offers', '/blog', '/help', '/brands', '/collections', '/exams', '/bulk-order', '/become-a-vendor']));
    check(in_array("/product/$slug", $paths, true) && in_array('/contact', $paths, true), 'the rest stays in the sitemap');
    $llms = Llms::text();
    foreach (['/blog', '/help', '/exams', '/bulk-order', '/track-order', '/feeds/google.xml', '## Collections'] as $word) {
        check(!str_contains($llms, $word), "llms.txt no longer names $word");
    }
    check(!isset(StructuredData::all()['website']['potentialAction']), 'no search in the structured data');
});

test('features: what products and orders say follows the switches', static function (): void {
    openShop();
    $id = makeProduct(['stock_qty' => 2, 'low_stock_threshold' => 5, 'rating_avg' => '4.50', 'rating_count' => 12]);
    $card = static fn (): array => (new Browser())->send('GET', "/products/by-ids?ids=$id")['data'][0];
    same([4.5, 12, 2], [(float) $card()['rating_avg'], $card()['rating_count'], $card()['low_stock_left']]);
    features(['reviews' => false, 'stock_notice' => false]);
    same([0.0, 0, null], [(float) $card()['rating_avg'], $card()['rating_count'], $card()['low_stock_left']]);

    $buyer = new Shopper();
    $number = $buyer->order([$id => 1], 'cod')['order_number'];
    same(true, $buyer->send('GET', "/account/orders/$number")['data']['can_cancel']);
    features(['order_cancel' => false, 'returns' => false]);
    same(false, $buyer->send('GET', "/account/orders/$number")['data']['can_cancel']);
    same([403, 403], [$buyer->send('POST', "/account/orders/$number/cancel", [])['status'], $buyer->send('POST', "/account/orders/$number/returns", [])['status']]);
});

test('features: undoing asks as well before something critical goes off', static function (): void {
    openShop();
    features(['shop_open' => false]);
    $admin = signIn('super_admin');
    same(200, $admin->send('PUT', '/admin/features', ['changes' => ['shop_open' => ['on' => true]]])['status']);
    $undo = "/admin/features/history/{$admin->send('GET', '/admin/features/history')['data'][0]['id']}/undo";
    same([422, true], [$admin->send('POST', $undo)['status'], Features::on('shop_open')]);
    same([200, false], [$admin->send('POST', $undo, ['confirm' => ['shop_open']])['status'], Features::on('shop_open')]);
});

test('features: without the offers page the coupons stay, without coupons their list is empty', static function (): void {
    openShop();
    makeCoupon('OFFER10', ['type' => 'percent', 'value' => '10.00']);
    makeCoupon('SECRET', ['is_public' => 0]);
    features(['offers' => false]);
    $codes = static fn (): array => array_column((new Browser())->send('GET', '/coupons')['data'], 'code');
    check(in_array('OFFER10', $codes(), true) && !in_array('SECRET', $codes(), true), 'only public coupons');
    features(['coupons' => false]);
    same([], $codes());
});

test('features: the search suggests no page that is gone', static function (): void {
    openShop();
    Db::insert('brands', ['name' => 'Zebra Press', 'slug' => 'zebra-press']);
    Db::insert('authors', ['name' => 'Zebra Khan', 'slug' => 'zebra-khan']);
    $found = static function (): array {
        $answer = (new Browser())->send('GET', '/search/suggest?q=zebra')['data'];
        return [count($answer['brands']), count($answer['authors'])];
    };
    same([1, 1], $found());
    features(['brands' => false]);
    same([0, 1], $found());
    features(['authors' => false]);
    same([0, 0], $found());
});

test('features: a coupon in the cart stops working and says so', static function (): void {
    openShop();
    $id = makeProduct(['price' => '500.00', 'mrp' => '500.00']);
    makeCoupon('SAVE10', ['type' => 'percent', 'value' => '10.00']);
    $visitor = new Shopper();
    $visitor->fill([$id => 1], 'SAVE10');
    same('SAVE10', $visitor->send('GET', '/cart')['data']['coupon']['code']);
    features(['coupons' => false]);
    $cart = $visitor->send('GET', '/cart')['data'];
    same([null, 'Coupons are not available at the moment.'], [$cart['coupon'], $cart['coupon_message']]);
});

test('features: without e-books no digital product is left, but the library stays', static function (): void {
    openShop();
    $top = makeCategory('digital-things');
    $leaf = makeCategory('pdf-things', $top);
    [$ebook] = makeEbook(['category_id' => $leaf]);
    makeProduct();
    $slug = Db::value('SELECT slug FROM products WHERE id = ?', [$ebook]);
    $visitor = new Browser();
    $slugs = static fn (): array => array_column($visitor->send('GET', '/categories')['data'], 'slug');
    same(200, $visitor->send('GET', "/products/$slug")['status']);
    check(in_array('digital-things', $slugs(), true), 'the category is there');
    same([], CategoryTree::hiddenUrls());
    features(['ebooks' => false]);
    // Links of the design to these categories are dead now.
    check(in_array('/category/digital-things', CategoryTree::hiddenUrls(), true), 'the storefront knows which categories went with the e-books');
    same(false, Features::site()['/category/digital-things']);
    same(404, $visitor->send('GET', "/products/$slug")['status']);
    same(['physical'], array_values(array_unique(array_column($visitor->send('GET', '/products')['data'], 'type'))));
    check(!in_array('digital-things', $slugs(), true), 'a category of nothing but e-books goes, too');
    same(200, signIn('customer', 'store')->send('GET', '/account/library')['status']);
});

test('features: switches kept in the settings change those settings', static function (): void {
    openShop(['cod_enabled' => true]);
    $admin = signIn('super_admin');
    Integrations::save('cashfree', ['app_id' => 'TEST1', 'mode' => 'sandbox'], ['secret_key' => 'secret-secret'], true);
    $put = static fn (array $changes): array => $admin->send('PUT', '/admin/features', ['changes' => array_map(static fn (bool $on): array => ['on' => $on], $changes), 'confirm' => array_keys($changes)]);
    same(200, $put(['cod' => false])['status']);
    same(false, Settings::get('cod_enabled'));
    same(false, $admin->send('GET', '/admin/settings')['data']['cod_enabled']);
    same(409, $put(['online_payment' => false])['status'], 'one way to pay has to stay');
    same(true, Integrations::row('cashfree')['is_active']);
    same(200, $put(['cod' => true, 'online_payment' => false])['status']);
    same([false, 'secret-secret'], [Integrations::row('cashfree')['is_active'], Integrations::row('cashfree')['secrets']['secret_key']]);
    same(200, $put(['online_payment' => true])['status']);
    same(true, Settings::cashfreeActive());
    same(409, $put(['whatsapp_updates' => true])['status'], 'without keys nothing can be switched on');
});

test('features: flows about a function that is off reach nobody', static function (): void {
    openShop();
    $flow = static fn (string $trigger, string $goal = 'none'): array => ['trigger' => ['type' => $trigger], 'goal' => $goal];
    same(false, Occasion::isOff($flow('wishlist_cheaper')));
    features(['wishlist' => false, 'review_writing' => false, 'coupons' => false]);
    same([true, true, true, true, false], [
        Occasion::isOff($flow('wishlist_cheaper')), Occasion::isOff($flow('back_in_stock')), Occasion::isOff($flow('coupon_expiring')), Occasion::isOff($flow('order_delivered', 'reviewed')), Occasion::isOff($flow('order_delivered')),
    ]);
});
