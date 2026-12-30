<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Store\Checkout\Coupons;
use Gimt\Support\Auth;

require_once __DIR__ . '/admin_ops_fixtures.php';
require_once __DIR__ . '/admin_catalog_fixtures.php';

/** Cases found in the review of the admin panel. Sales of this file are in June 2021, away from the other test files. */
$admin = signIn('super_admin');
$buyer = signIn('customer', Auth::STORE);
$buyerId = userOf($buyer);
$shelf = Shop::category('review-shelf', Shop::category('review-books'));
$fields = static fn (array $answer): array => array_keys($answer['error']['fields'] ?? []);
$reports = static function () use ($admin): array {
    $june = 'from=2021-06-01&to=2021-06-30';
    $summary = $admin->send('GET', "/admin/reports/sales?$june")['data']['summary'];
    $tax = $admin->send('GET', "/admin/reports/tax?$june")['data'];
    same((float) $summary['tax'], (float) $tax['total_tax'], 'both reports show the same GST');
    same(sumPaise([$summary], 'net_sales'), sumPaise([$summary], 'gross_sales', 'shipping') - sumPaise([$summary], 'discounts', 'refunds'), 'the summary adds up');
    same(sumPaise([$summary], 'net_sales'), sumPaise(csvRows($admin, "/admin/reports/sales?$june&format=csv"), 'Net sales'), 'the file shows the same net sales');
    return array_map('floatval', [$summary['net_sales'], $summary['refunds'], $tax['total_taxable'], $tax['total_tax']]);
};

test('returning a double payment leaves the sale and its GST in the reports', static function () use ($admin, $reports): void {
    $customer = Db::insert('users', ['name' => 'Paid twice', 'email' => 'paid-twice@review.test', 'password_hash' => '!']);
    $order = makeOrder($customer, [[makeProduct(), '500.00', 1, '18', '9608', '300.00', '0']], [
        'status' => 'delivered', 'payment_method' => 'cashfree', 'payment_status' => 'paid', 'placed_at' => '2021-06-10 12:00:00',
    ]);
    foreach ([1, 2] as $attempt) {
        Db::insert('payments', ['order_id' => $order, 'gateway' => 'cashfree', 'gateway_order_id' => "TWICE-$attempt", 'amount' => '500.00', 'status' => 'success']);
    }
    $refund = static function (float $amount) use ($admin, $order): array {
        $answer = $admin->send('POST', "/admin/orders/$order/refund", ['amount' => $amount, 'reason' => 'Paid twice', 'mode' => 'manual']);
        same(200, $answer['status'], json_encode($answer['error']));
        return [$answer['data']['payment_status'], (float) $answer['data']['refundable_amount']];
    };
    $spent = static fn (): float => (float) $admin->send('GET', "/admin/customers/$customer")['data']['total_spent'];
    same([500.0, 0.0, 423.73, 76.27], $reports());

    same(['paid', 700.0], $refund(300), 'part of the second payment');
    same([[500.0, 0.0, 423.73, 76.27], 500.0], [$reports(), $spent()]);
    same(['paid', 500.0], $refund(200), 'the rest of it');
    same([[500.0, 0.0, 423.73, 76.27], 500.0], [$reports(), $spent()]);

    same(['partially_refunded', 300.0], $refund(200), 'a real refund');
    same([[300.0, 200.0, 254.24, 45.76], 300.0], [$reports(), $spent()]);
    same(['refunded', 0.0], $refund(300));
    same([[0.0, 500.0, 0.0, 0.0], 0.0], [$reports(), $spent()], 'never below zero');
});

$inviteLink = static function (string $email): ?string {
    $mail = (string) Db::value('SELECT html FROM email_outbox WHERE to_email = ? ORDER BY id DESC LIMIT 1', [$email]);
    return preg_match('#/reset-password\?token=([\w-]{43})#', $mail, $m) === 1 ? $m[1] : null;
};

test('correcting the address of a new colleague moves the invitation', static function () use ($admin, $inviteLink): void {
    $member = ['name' => 'Rahul Verma', 'phone' => null, 'role' => 'super_admin', 'status' => 'active'];
    $id = $admin->send('POST', '/admin/staff', ['email' => 'rahul@gmial.test'] + $member)['data']['id'];
    $stray = $inviteLink('rahul@gmial.test');
    $stranger = new Browser();
    $choose = static fn (string $token, string $password): int => $stranger->send('POST', '/auth/reset-password', ['token' => $token, 'password' => $password])['status'];
    $login = static fn (string $email, string $password): int => (new Browser())->send('POST', '/admin/login', ['email' => $email, 'password' => $password])['status'];

    same(200, $admin->send('PUT', "/admin/staff/$id", ['email' => 'rahul@gmail.test'] + $member)['status']);
    same(422, $choose($stray, 'stranger 123'), 'the old link is dead');
    same('Changed staff member Rahul Verma, e-mail rahul@gmial.test to rahul@gmail.test, role Super Admin, active', Db::value("SELECT summary FROM audit_logs WHERE action = 'staff.update' ORDER BY id DESC LIMIT 1"));

    // The stranger was faster this time and has chosen a password before the next correction.
    same(200, $choose($inviteLink('rahul@gmail.test'), 'stranger 123'));
    same(200, $admin->send('PUT', "/admin/staff/$id", ['email' => 'rahul@school.test'])['status']);
    same(401, $login('rahul@school.test', 'stranger 123'), 'a password chosen through the old link is worth nothing');
    same(200, $choose($inviteLink('rahul@school.test'), 'the real rahul'));
    same(200, $login('rahul@school.test', 'the real rahul'));

    $mails = static fn (): int => Db::value('SELECT COUNT(*) FROM email_outbox');
    $sent = $mails();
    same(200, $admin->send('PUT', "/admin/staff/$id", ['email' => 'Rahul@School.test', 'role' => 'orders'])['status']);
    same([$sent, 1], [$mails(), Db::value('SELECT COUNT(*) FROM sessions WHERE user_id = ?', [$id])], 'the same address is no change');
});

test('an invitation can be repeated or taken back until the first login', static function () use ($admin, $inviteLink): void {
    $id = $admin->send('POST', '/admin/staff', ['name' => 'Meena Das', 'email' => 'meena@school.test', 'role' => 'orders'])['data']['id'];
    $first = $inviteLink('meena@school.test');
    same(200, $admin->send('POST', "/admin/staff/$id/invite")['status']);
    check($inviteLink('meena@school.test') !== $first, 'a new link was sent');
    same(422, (new Browser())->send('POST', '/auth/reset-password', ['token' => $first, 'password' => 'old link 123'])['status']);
    same(200, $admin->send('DELETE', "/admin/staff/$id")['status']);
    same(404, $admin->send('DELETE', "/admin/staff/$id")['status']);

    $worker = userOf(signIn('orders', values: ['last_login_at' => date('Y-m-d H:i:s')]));
    same([409, 409], [$admin->send('DELETE', "/admin/staff/$worker")['status'], $admin->send('POST', "/admin/staff/$worker/invite")['status']]);
});

test('a colleague who already works here keeps the password when the address changes', static function () use ($admin, $inviteLink): void {
    $member = signIn('support', Auth::ADMIN, ['last_login_at' => date('Y-m-d H:i:s'), 'password_hash' => Auth::hash('my password')]);
    $id = userOf($member);
    $old = Db::value('SELECT email FROM users WHERE id = ?', [$id]);
    (new Browser())->send('POST', '/auth/forgot-password', ['email' => $old]);
    check($inviteLink($old) !== null, 'a reset link is under way to the old address');
    same(200, $admin->send('PUT', "/admin/staff/$id", ['email' => 'moved@review.test'])['status']);
    same([401, 422], [$member->send('GET', '/admin/me')['status'], (new Browser())->send('POST', '/auth/reset-password', ['token' => $inviteLink($old), 'password' => 'old inbox 1'])['status']]);
    same([null, 200], [$inviteLink('moved@review.test'), (new Browser())->send('POST', '/admin/login', ['email' => 'moved@review.test', 'password' => 'my password'])['status']]);
});

test('changing your own address keeps you signed in', static function (): void {
    $self = signIn('super_admin');
    same(200, $self->send('PUT', '/admin/staff/' . userOf($self), ['email' => 'myself@review.test'])['status']);
    same('myself@review.test', $self->send('GET', '/admin/me')['data']['user']['email'] ?? null);
});

/** An e-book with $files full files, through the API like in the panel. */
$ebook = static function (string $name, int $files = 1, array $values = []) use ($admin, $shelf): array {
    $created = $admin->send('POST', '/admin/products', Shop::product($shelf, $values + ['type' => 'digital', 'name' => $name, 'status' => 'draft']));
    same(201, $created['status'], json_encode($created['error']));
    for ($n = 1; $n <= $files; $n++) {
        same(201, Shop::upload($admin, '/admin/ebooks/files', "$name $n.pdf", "%PDF-1.4\n$name $n", ['product_id' => (string) $created['data']['id'], 'title' => "$name $n"])['status']);
    }
    return $admin->send('GET', "/admin/products/{$created['data']['id']}")['data'];
};
$sell = static function (int $productId) use ($buyerId): int {
    $order = Shop::order([[$productId, '99.00', 1]], '2020-06-01 10:00:00', ['payment_method' => 'cashfree', 'payment_status' => 'paid', 'has_physical' => 0, 'status' => 'delivered']);
    return Db::insert('digital_entitlements', ['user_id' => $buyerId, 'product_id' => $productId, 'order_id' => $order, 'order_item_id' => Db::value('SELECT id FROM order_items WHERE order_id = ?', [$order])]);
};
$edit = static fn (array $product, array $values): array => $admin->send('PUT', "/admin/products/{$product['id']}", $values + $product);

test('a sold digital set keeps the files of the e-books in it', static function () use ($admin, $buyer, $ebook, $sell, $edit, $fields): void {
    [$a, $b, $spare] = [$ebook('Set A'), $ebook('Set B'), $ebook('Set C')];
    $items = static fn (array ...$products): array => array_map(static fn (array $p): array => ['product_id' => $p['id'], 'qty' => 1], $products);
    $set = $ebook('Whole set', 0, ['is_combo' => true, 'bundle_items' => $items($a, $b)]);
    $entitlement = $sell($set['id']);
    $library = static fn (): array => array_column($buyer->send('GET', '/account/library')['data'][0]['files'] ?? [], 'title');
    same(['Set A 1', 'Set B 1'], $library());

    $path = "/admin/ebooks/files/{$b['digital_files'][0]['id']}";
    foreach ([['DELETE', null], ['PATCH', ['is_active' => false]], ['PATCH', ['is_sample' => true]]] as [$method, $body]) {
        same(409, $admin->send($method, $path, $body)['status'], $method . json_encode($body));
    }
    same(['bundle_items'], $fields($edit($set, ['bundle_items' => []])), 'an empty set');
    same(['bundle_items'], $fields($edit($set, ['bundle_items' => $items($a, $spare)])), 'one e-book swapped for another');
    same(['is_combo'], $fields($edit($set, ['is_combo' => false])), 'no set any more');
    same(['type'], $fields($edit($b, ['type' => 'physical'])), 'no e-book any more');
    same(['Set A 1', 'Set B 1'], $library());

    same(200, $edit($set, ['bundle_items' => $items($a, $b, $spare)])['status'], 'more is fine');
    same(200, $edit($set, ['price' => 249, 'bundle_items' => $items($b, $a, $spare)])['status'], 'so is another order');
    same(['Set A 1', 'Set B 1', 'Set C 1'], $library());

    Db::update('digital_entitlements', ['revoked_at' => date('Y-m-d H:i:s')], ['id' => $entitlement]);
    same(200, $admin->send('DELETE', $path)['status'], 'nobody holds the set any more');
    same(200, $edit($set, ['bundle_items' => $items($a)])['status']);
});

test('an e-book is only on sale with a file to download', static function () use ($admin, $ebook, $edit, $fields, $shelf): void {
    same(['status'], $fields($admin->send('POST', '/admin/products', Shop::product($shelf, ['type' => 'digital', 'status' => 'active']))));
    [$empty, $full] = [$ebook('No file yet', 0), $ebook('With file')];
    Shop::upload($admin, '/admin/ebooks/files', 'sample.pdf', "%PDF-1.4\nsample", ['product_id' => (string) $empty['id'], 'is_sample' => '1']);
    same(['status'], $fields($edit($empty, ['status' => 'active'])), 'a free sample is not enough');
    $activate = static fn (int ...$ids): array => $admin->send('POST', '/admin/products/bulk', ['ids' => $ids, 'action' => 'activate']);
    $refused = $activate($full['id'], $empty['id']);
    same(409, $refused['status']);
    check(str_contains($refused['error']['message'], 'No file yet') && !str_contains($refused['error']['message'], 'With file'), $refused['error']['message']);
    same('draft', Db::value('SELECT status FROM products WHERE id = ?', [$full['id']]), 'all or nothing');
    same(1, $activate($full['id'])['data']['updated']);
    same(200, $edit($full, ['status' => 'active', 'price' => 111])['status']);

    $path = "/admin/ebooks/files/{$full['digital_files'][0]['id']}";
    same([409, 409], [$admin->send('DELETE', $path)['status'], $admin->send('PATCH', $path, ['is_active' => false])['status']]);
    check(is_file(Config::storage('ebooks/' . Db::value('SELECT storage_path FROM digital_files WHERE id = ?', [$full['digital_files'][0]['id']]))), 'the file is still there');

    $pair = $ebook('Two files', 2);
    same(1, $activate($pair['id'])['data']['updated']);
    $remove = static fn (int $n): int => $admin->send('DELETE', "/admin/ebooks/files/{$pair['digital_files'][$n]['id']}")['status'];
    same([200, 409], [$remove(0), $remove(1)], 'one of two files may go');

    $half = $ebook('Half a set', 0, ['is_combo' => true, 'bundle_items' => [['product_id' => $full['id'], 'qty' => 1], ['product_id' => $empty['id'], 'qty' => 1]]]);
    same(['status'], $fields($edit($half, ['status' => 'active'])), 'every e-book of a set needs its file, as in the cart');
    $set = $ebook('Set on sale', 0, ['is_combo' => true, 'bundle_items' => [['product_id' => $full['id'], 'qty' => 1]]]);
    same(200, $edit($set, ['status' => 'active'])['status'], 'a set sells the files of its e-books');
    same(200, $edit($full, ['status' => 'archived'])['status']);
    same(409, $admin->send('DELETE', $path)['status'], 'the set on sale still needs it');
    same(1, $admin->send('POST', '/admin/products/bulk', ['ids' => [$set['id']], 'action' => 'archive'])['data']['updated']);
    same(200, $admin->send('DELETE', $path)['status']);
});

test('a combo holds either parcels or downloads, never both', static function () use ($admin, $ebook, $edit, $fields, $shelf): void {
    $create = static fn (string $type, array $products): array => $admin->send('POST', '/admin/products', Shop::product($shelf, [
        'type' => $type, 'status' => 'draft', 'is_combo' => true, 'bundle_items' => array_map(static fn (array $p): array => ['product_id' => $p['id'], 'qty' => 1], $products),
    ]));
    $book = $admin->send('POST', '/admin/products', Shop::product($shelf, ['name' => 'Printed half']))['data'];
    $file = $ebook('Digital half');
    same([['bundle_items'], ['bundle_items']], [$fields($create('physical', [$book, $file])), $fields($create('digital', [$file, $book]))]);
    $pack = $create('physical', [$book]);
    same([201, 201], [$pack['status'], $create('digital', [$file])['status']]);
    same(['type'], $fields($edit($book, ['type' => 'digital', 'status' => 'draft'])), 'part of a pack that is shipped');
    same(['bundle_items'], $fields($edit($pack['data'], ['type' => 'digital'])));
});

test('a cash parcel that comes back closes its order', static function () use ($admin, $buyerId, $reports): void {
    $before = $reports();
    $grossProfit = static fn (): float => (float) $admin->send('GET', '/admin/reports/accounting?from=2021-06-01&to=2021-06-30')['data']['gross_profit'];
    $profit = $grossProfit();
    $product = makeProduct(['stock_qty' => 9, 'sold_count' => 4]);
    $coupon = Db::insert('coupons', ['code' => 'CASHBACK', 'title' => 'C', 'type' => 'fixed', 'value' => 10, 'used_count' => 1]);
    $ship = static function (array $values) use ($buyerId, $product): array {
        $order = makeOrder($buyerId, [[$product, '700.00', 1, '18', '9608', '300.00', '0']], $values + ['status' => 'shipped', 'placed_at' => '2021-06-20 12:00:00']);
        $isCod = ($values['payment_method'] ?? 'cod') === 'cod';
        Db::insert('payments', ['order_id' => $order, 'gateway' => $isCod ? 'cod' : 'cashfree', 'gateway_order_id' => "BACK-$order", 'amount' => '700.00', 'status' => $isCod ? 'pending' : 'success']);
        return [$order, Db::insert('shipments', ['order_id' => $order, 'courier' => 'Delhivery', 'tracking_number' => "BACK$order", 'status' => 'shipped'])];
    };
    $mark = static fn (int $shipment, string $status): array => $admin->send('PATCH', "/admin/shipments/$shipment", ['status' => $status]);

    [$order, $shipment] = $ship(['coupon_code' => 'CASHBACK', 'coupon_discount' => '0']);
    Db::insert('coupon_redemptions', ['coupon_id' => $coupon, 'user_id' => $buyerId, 'order_id' => $order, 'amount' => '10.00']);
    same(700.0, $reports()[0] - $before[0]);
    same('failed', $mark($shipment, 'failed')['data']['status']);
    same('shipped', Db::value('SELECT status FROM orders WHERE id = ?', [$order]), 'the courier may try again');

    same('returned', $mark($shipment, 'returned')['data']['status']);
    $detail = $admin->send('GET', "/admin/orders/$order")['data'];
    same(['cancelled', 'unpaid', [], 'returned', 'expired'], [$detail['status'], $detail['payment_status'], $detail['next_statuses'], $detail['shipments'][0]['status'], $detail['payments'][0]['status']]);
    same('The parcel came back undelivered.', $detail['cancel_reason']);
    same([10, 3], array_values(Db::one('SELECT stock_qty, sold_count FROM products WHERE id = ?', [$product])));
    same(0, Db::value('SELECT used_count FROM coupons WHERE id = ?', [$coupon]));
    same($before, $reports(), 'no revenue and no GST');
    same([409, 10], [$mark($shipment, 'returned')['status'], Shop::stock($product)], 'only once');

    [$paid, $parcel] = $ship(['payment_method' => 'cashfree', 'payment_status' => 'paid']);
    same('returned', $mark($parcel, 'returned')['data']['status']);
    $detail = $admin->send('GET', "/admin/orders/$paid")['data'];
    same(['packed', 'paid', ['shipped', 'cancelled'], 10], [$detail['status'], $detail['payment_status'], $detail['next_statuses'], Shop::stock($product)], 'a paid order waits for a decision: send again or refund');
    same(200, $admin->send('POST', "/admin/orders/$paid/ship", ['courier' => 'DTDC', 'tracking_number' => 'AGAIN1'])['status']);
    $parcels = $admin->send('GET', "/admin/orders/$paid")['data']['shipments'];
    same(['returned', 'shipped'], array_column($parcels, 'status'), 'sent again');
    $mark($parcels[1]['id'], 'returned');
    same(200, $admin->send('POST', "/admin/orders/$paid/refund", ['amount' => 700, 'reason' => 'Came back', 'mode' => 'manual'])['status']);
    same(200, $admin->send('POST', "/admin/orders/$paid/cancel", ['reason' => 'Came back twice'])['status']);
    same(['cancelled', 'refunded', 11], [...array_values(Db::one('SELECT status, payment_status FROM orders WHERE id = ?', [$paid])), Shop::stock($product)], 'the piece is back in stock');
    same($profit, $grossProfit(), 'neither revenue nor cost is left');
});

$upload = static function (string $name) use ($admin): array {
    ob_start();
    imagepng(imagecreatetruecolor(20, 20));
    return Shop::upload($admin, '/admin/media', "$name.png", ob_get_clean(), ['folder' => 'misc'])['data'];
};

test('images in FAQ answers and past orders are in use', static function () use ($admin, $buyer, $buyerId, $upload): void {
    $image = $upload('How to order');
    $faq = $admin->send('POST', '/admin/cms/faqs', ['topic' => 'Orders', 'question' => 'How do I order?', 'answer' => "<p>So: <img src=\"/media/{$image['path']}\" alt=\"Steps\"></p>", 'is_active' => true])['data'];
    check(str_contains($faq['answer'], $image['path']), 'the answer keeps its image');
    $refused = $admin->send('DELETE', "/admin/media/{$image['id']}");
    same([409, true], [$refused['status'], str_contains((string) ($refused['error']['message'] ?? ''), 'How do I order?')]);
    $admin->send('DELETE', "/admin/cms/faqs/{$faq['id']}");
    same(200, $admin->send('DELETE', "/admin/media/{$image['id']}")['status']);

    $cover = $upload('First cover');
    $order = makeOrder($buyerId, [[makeProduct(['name' => 'Sold with a cover']), '80.00', 1, '0', null, null, '0']], ['placed_at' => '2020-06-01 10:00:00']);
    Db::update('order_items', ['image' => $cover['path']], ['order_id' => $order]);
    $refused = $admin->send('DELETE', "/admin/media/{$cover['id']}");
    same([409, true], [$refused['status'], str_contains((string) ($refused['error']['message'] ?? ''), 'Sold with a cover')]);
    check(!str_contains($refused['error']['message'], 'Choose another image'), 'nobody can change a past order');
    check(is_file(Config::media($cover['path'])), 'the file is still there');
});

test('a coupon keeps its code while an unpaid order holds it', static function () use ($admin, $buyerId, $fields): void {
    $coupon = ['code' => 'ONLYONE', 'title' => 'One use', 'type' => 'fixed', 'value' => 50, 'usage_limit' => 1, 'is_active' => true];
    $id = $admin->send('POST', '/admin/coupons', $coupon)['data']['id'];
    $order = makeOrder($buyerId, [[makeProduct(), '500.00', 1, '0', null, null, '50.00']], ['status' => 'pending_payment', 'payment_method' => 'cashfree', 'placed_at' => null, 'coupon_code' => 'ONLYONE', 'created_at' => '2020-06-01 10:00:00']);
    same(['code'], $fields($admin->send('PUT', "/admin/coupons/$id", ['code' => 'ONLYONE2'] + $coupon)));
    same(409, $admin->send('DELETE', "/admin/coupons/$id")['status']);
    same('Renamed title', $admin->send('PUT', "/admin/coupons/$id", ['title' => 'Renamed title', 'code' => 'onlyone'] + $coupon)['data']['title'], 'everything else can change');

    Db::tx(static fn () => Coupons::redeem(Db::one('SELECT * FROM orders WHERE id = ?', [$order])));
    Db::update('orders', ['status' => 'cancelled'], ['id' => $order]);
    same(1, $admin->send('GET', '/admin/coupons?q=ONLYONE')['data'][0]['used_count'], 'the use is counted');
    same('ONLYONE2', $admin->send('PUT', "/admin/coupons/$id", ['code' => 'ONLYONE2'] + $coupon)['data']['code'], 'free again once the order is settled');
});

test('search follows a category to its new parent', static function () use ($admin): void {
    [$alpha, $beta] = [Shop::category('alphaparent'), Shop::category('betaparent')];
    [$moving, $staying] = [Shop::category('movingcat', $alpha), Shop::category('stayingcat', $alpha)];
    [$moved, $other] = [makeProduct(['category_id' => $moving, 'search_text' => 'Movingcat Alphaparent']), makeProduct(['category_id' => $staying, 'search_text' => 'untouched'])];
    $text = static fn (int $id): string => Db::value('SELECT search_text FROM products WHERE id = ?', [$id]);
    $items = static fn (int $parent): array => ['items' => [
        ['id' => $moving, 'sort_order' => 1, 'parent_id' => $parent], ['id' => $staying, 'sort_order' => 2, 'parent_id' => $alpha],
    ]];
    same(200, $admin->send('POST', '/admin/categories/reorder', $items($beta))['status']);
    same([true, false], [str_contains($text($moved), 'Betaparent'), str_contains($text($moved), 'Alphaparent')], 'reorder');
    same('untouched', $text($other), 'products that stay are left alone');

    same(200, $admin->send('PUT', "/admin/categories/$moving", ['name' => 'Movingcat', 'slug' => 'movingcat', 'parent_id' => $alpha, 'is_active' => true])['status']);
    same([false, true], [str_contains($text($moved), 'Betaparent'), str_contains($text($moved), 'Alphaparent')], 'update');
});

$csv = static function (array $rows, array $form = []) use ($admin): array {
    $lines = array_map(static fn (array $row): string => implode(',', $row), [['sku', 'name', 'category', 'mrp', 'price', 'slug', 'weight_grams'], ...array_map(static fn (array $row): array => [...$row, 100], $rows)]);
    return Shop::upload($admin, '/admin/products/import', 'products.csv', implode("\n", $lines), $form)['data'];
};

test('an SKU that looks like a formula survives export and import', static function () use ($admin, $shelf): void {
    foreach (['-ABC-1', '=ABC-2', '+ABC-3', '@ABC-4'] as $sku) {
        same(201, $admin->send('POST', '/admin/products', Shop::product($shelf, ['sku' => $sku, 'name' => "Formula $sku"]))['status']);
    }
    $export = Shop::download($admin, '/admin/products/export?q=ABC-');
    check(str_contains($export, "'-ABC-1"), 'the file is safe to open in a spreadsheet');
    foreach ([['dry_run' => '1'], []] as $form) {
        same(['created' => 0, 'updated' => 4, 'errors' => []], Shop::upload($admin, '/admin/products/import', 'products.csv', $export, $form)['data']);
    }
});

test('a dry run finds an address that is used twice in the file', static function () use ($csv): void {
    $rows = [['A1', 'First', 'review-shelf', 100, 90, 'same-slug'], ['A2', 'Second', 'review-shelf', 100, 90, 'same-slug'], ['A3', 'Third', 'review-shelf', 100, 90, ''], ['A4', 'Fourth', 'review-shelf', 100, 90, '']];
    $dry = $csv($rows, ['dry_run' => '1']);
    same([3, [3]], [$dry['created'], array_column($dry['errors'], 'row')]);
    check(str_contains($dry['errors'][0]['message'], 'same-slug') && str_contains($dry['errors'][0]['message'], 'row 2'), $dry['errors'][0]['message']);
    same($dry, $csv($rows), 'the real import says the same');
});
