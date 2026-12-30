<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Store\Cart\CartService;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Orders\ReturnService;
use Gimt\Store\Payments\PaymentService;

/** Cases found in the review of cart, orders, payments, returns and the library. */
require_once __DIR__ . '/commerce_support.php';
require_once __DIR__ . '/admin_ops_fixtures.php';

$gateway = shop();
$staff = signIn('super_admin');

test('returning a double payment leaves the sale in the reports', static function () use ($gateway, $staff): void {
    $shopper = new Shopper();
    $order = $shopper->order([makeProduct(['price' => '1000.00', 'mrp' => '1000.00', 'gst_rate' => '12.00']) => 1]);
    $number = $order['order_number'];
    $gateway->states["$number-1"] = ['state' => 'closed', 'payment' => null];
    same("session-$number-2", $shopper->send('POST', "/orders/$number/pay")['data']['payment_session_id']);
    $gateway->pay("$number-2", 1000);
    same('paid', $shopper->send('POST', "/orders/$number/verify-payment")['data']['status']);
    $gateway->pay("$number-1", 1000);
    same(200, webhook(paymentEvent("$number-1", 1000))['status']);
    same(200000, PaymentService::refundable($order['id']));
    // A period of its own, away from the other tests.
    Db::exec("UPDATE orders SET placed_at = '2018-06-15 12:00:00' WHERE id = ?", [$order['id']]);
    $books = static function () use ($staff, $order, $shopper): array {
        $summary = $staff->send('GET', '/admin/reports/sales?from=2018-06-01&to=2018-06-30')['data']['summary'];
        return [
            (float) $summary['net_sales'],
            (float) $summary['tax'],
            (float) $staff->send('GET', '/admin/reports/tax?from=2018-06-01&to=2018-06-30')['data']['total_tax'],
            (float) $staff->send('GET', "/admin/customers/$shopper->id")['data']['total_spent'],
        ];
    };
    same([1000.0, 107.14, 107.14, 1000.0], $books(), 'before');

    PaymentService::refund($order['id'], 40000, 'Paid twice, first part', 'gateway', null);
    PaymentService::refund($order['id'], 60000, 'Paid twice, the rest', 'manual', null);
    same(['paid', '0.00', 100000], [orderRow($number)['payment_status'], orderRow($number)['refunded_total'], PaymentService::refundable($order['id'])]);
    same([1000.0, 107.14, 107.14, 1000.0], $books(), 'the duplicate went back');

    PaymentService::refund($order['id'], 25000, 'Goodwill', 'manual', null);
    same(['partially_refunded', '250.00', 750.0], [orderRow($number)['payment_status'], orderRow($number)['refunded_total'], $books()[0]]);
    OrderService::cancel($order['id'], 'Not needed', null, byAdmin: true);
    PaymentService::refund($order['id'], 75000, 'Cancelled', 'manual', null);
    same(['refunded', '1000.00', 0], [orderRow($number)['payment_status'], orderRow($number)['refunded_total'], PaymentService::refundable($order['id'])]);
    same([0.0, 0.0, 0.0, 0.0], $books(), 'everything went back');
});

test('an e-book cannot be bought before its file is there', static function () use ($gateway): void {
    $shopper = new Shopper();
    $ebook = makeProduct(['type' => 'digital', 'name' => 'Early notes', 'price' => '199.00', 'mrp' => '199.00']);
    $file = static fn (int $product, array $values = []): int => Db::insert('digital_files', $values + ['product_id' => $product, 'title' => 'File', 'storage_path' => bin2hex(random_bytes(8)) . '.pdf', 'original_name' => 'a.pdf']);
    $add = static fn (int $id): array => $shopper->send('POST', '/cart/items', ['product_id' => $id, 'qty' => 1]);

    $reply = $add($ebook);
    same([409, 'out_of_stock', 'Early notes: not available yet.'], [$reply['status'], $reply['error']['code'] ?? null, $reply['error']['message'] ?? null]);
    $file($ebook, ['is_sample' => 1]);
    $file($ebook, ['is_active' => 0]);
    same(409, $add($ebook)['status'], 'a sample or a hidden file is not enough');
    $real = $file($ebook);
    same([200, null], [$add($ebook)['status'], $shopper->send('GET', '/cart')['data']['items'][0]['issue']]);

    Db::update('digital_files', ['is_active' => 0], ['id' => $real]);
    same('Not available yet', $shopper->send('GET', '/cart')['data']['items'][0]['issue'], 'the file was taken away again');
    same(409, $shopper->checkout()['status']);
    same(0, Db::value('SELECT COUNT(*) FROM orders WHERE user_id = ?', [$shopper->id]));
    Db::update('digital_files', ['is_active' => 1], ['id' => $real]);
    same(200, $shopper->checkout()['status']);

    // A set needs a file of its own, or one for every e-book in it.
    $set = makeProduct(['type' => 'digital', 'is_combo' => 1, 'price' => '299.00', 'mrp' => '299.00']);
    same(409, $add($set)['status'], 'an empty set');
    $second = makeProduct(['type' => 'digital']);
    Db::insertMany('product_bundle_items', [['bundle_id' => $set, 'product_id' => $ebook, 'qty' => 1], ['bundle_id' => $set, 'product_id' => $second, 'qty' => 1]]);
    same(409, $add($set)['status'], 'half of the set is missing');
    $own = $file($set);
    same(200, $add($set)['status'], 'the set has a file of its own');
    Db::delete('digital_files', ['id' => $own]);
    $file($second);
    same(null, array_column($shopper->send('GET', '/cart')['data']['items'], 'issue', 'line_total')[299] ?? null, 'every member has a file');

    // Nothing without files comes along from a guest cart.
    $guest = new Browser();
    same(200, $guest->send('POST', '/cart/items', ['product_id' => $second, 'qty' => 1])['status']);
    Db::delete('digital_files', ['product_id' => $second]);
    $other = new Shopper();
    CartService::mergeGuest($other->id, $guest->cookies['gimt_cart']);
    same([], $other->send('GET', '/cart')['data']['items']);
});

test('every file of a big set can be downloaded', static function () use ($gateway): void {
    $shopper = new Shopper();
    [$set, $first] = makeEbook(['is_combo' => 1]);
    $path = Db::value('SELECT storage_path FROM digital_files WHERE id = ?', [$first]);
    $more = static fn (int $product): int => Db::insert('digital_files', ['product_id' => $product, 'title' => 'Part', 'storage_path' => $path, 'original_name' => 'part.pdf', 'size_bytes' => 26]);
    foreach (range(1, 5) as $ignored) {
        $more($set);
    }
    $member = makeProduct(['type' => 'digital']);
    foreach (range(1, 6) as $ignored) {
        $more($member);
    }
    Db::insert('product_bundle_items', ['bundle_id' => $set, 'product_id' => $member, 'qty' => 1]);
    $shopper->paidOrder($gateway, [$set => 1]);
    $library = static fn (): array => $shopper->send('GET', '/account/library')['data'][0];
    $fetch = static function (int $fileId) use ($shopper, $library): int {
        $link = $shopper->send('POST', "/account/library/{$library()['entitlement_id']}/files/$fileId/link");
        return $link['status'] === 200 ? $shopper->send('GET', substr($link['data']['url'], strlen('/api/v1')))['status'] : $link['status'];
    };

    $files = array_column($library()['files'], 'id');
    same([12, 120, 120], [count($files), $library()['downloads_left'], $library()['max_downloads']]);
    same(array_fill(0, 12, 200), array_map($fetch, $files));
    same(108, $library()['downloads_left']);

    $new = $more($member);
    same([118, 130], [$library()['downloads_left'], $library()['max_downloads']], 'a file that is added later counts too');
    // The parts were put together in one file: what was bought stays downloadable.
    Db::exec('DELETE FROM digital_files WHERE product_id IN (?, ?) AND id <> ?', [$set, $member, $new]);
    same([1, 108, 200], [count($library()['files']), $library()['downloads_left'], $fetch($new)]);
    Db::exec('UPDATE digital_entitlements SET download_count = 120 WHERE id = ?', [$library()['entitlement_id']]);
    same([0, 409], [$library()['downloads_left'], $fetch($new)], 'the limit still ends');
});

test('each return needs its own refund', static function () use ($staff): void {
    $deliver = static function (array $prices, ?string $coupon = null): array {
        $shopper = new Shopper();
        $products = array_map(static fn (int $price): int => makeProduct(['price' => "$price.00", 'mrp' => "$price.00"]), $prices);
        $order = $shopper->order(array_fill_keys($products, 1), 'cod', $coupon);
        foreach (['processing', 'packed', 'shipped', 'out_for_delivery', 'delivered'] as $status) {
            OrderService::transition($order['id'], $status, null, null, notify: false);
        }
        $file = static function (int $line) use ($shopper, $order): int {
            $items = Db::column('SELECT id FROM order_items WHERE order_id = ? ORDER BY id', [$order['id']]);
            $reply = $shopper->send('POST', "/account/orders/{$order['order_number']}/returns", ['order_item_id' => $items[$line], 'qty' => 1, 'reason' => 'Damaged']);
            same(201, $reply['status'], json_encode($reply['error']));
            ReturnService::update($reply['data']['id'], 'approved', null, false, null);
            ReturnService::update($reply['data']['id'], 'received', null, false, null);
            return $reply['data']['id'];
        };
        return [$order['id'], $file];
    };
    $finish = static fn (int $return): int => $staff->send('POST', "/admin/returns/$return", ['status' => 'refunded'])['status'];
    $refund = static fn (int $order, int $rupees): int => PaymentService::refund($order, $rupees * 100, 'Return', 'manual', null);

    [$order, $file] = $deliver([300, 500]);
    [$a, $b] = [$file(0), $file(1)];
    same(409, $finish($a), 'nothing was refunded');
    $refund($order, 300);
    same([200, 409], [$finish($a), $finish($b)], 'the refund was for the first book');
    $refund($order, 500);
    same(200, $finish($b));

    [$order, $file] = $deliver([300, 500]);
    [$a, $b] = [$file(0), $file(1)];
    $refund($order, 800);
    same([200, 200], [$finish($a), $finish($b)], 'one refund for both');

    [$order, $file] = $deliver([300, 500]);
    $a = $file(0);
    $refund($order, 250);
    same(200, $finish($a), 'the cost of sending it back was deducted, as the returns policy allows');

    [$order, $file] = $deliver([300, 500]);
    $refund($order, 100);
    Db::exec('UPDATE refunds SET created_at = NOW() - INTERVAL 1 MINUTE WHERE order_id = ?', [$order]);
    $a = $file(0);
    same(409, $finish($a), 'an earlier goodwill refund was not for this return');
    [$order, $file] = $deliver([300, 500]);
    $refund($order, 800);
    same(200, $finish($file(0)), 'everything was refunded before the return was requested');

    makeCoupon('FREEBOOK', ['value' => 100]);
    [, $file] = $deliver([600], 'FREEBOOK');
    same(200, $finish($file(0)), 'nothing was paid for the product, so there is nothing to refund');
});
