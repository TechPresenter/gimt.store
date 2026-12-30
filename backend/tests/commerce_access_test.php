<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Orders\ReturnService;
use Gimt\Store\Payments\PaymentService;

require_once __DIR__ . '/commerce_support.php';

$gateway = shop();
$deliver = static function (array $order): void {
    foreach (['processing', 'packed', 'shipped', 'out_for_delivery', 'delivered'] as $status) {
        OrderService::transition($order['id'], $status, null, null, notify: false);
    }
};

test('guests need to log in', static function (): void {
    foreach (['GET /wishlist', 'POST /checkout/quote', 'POST /checkout', 'GET /account', 'GET /account/addresses', 'GET /account/orders', 'GET /account/library', 'GET /downloads/x', 'POST /orders/GIMT1001/pay'] as $call) {
        same(401, (new Browser())->send(...explode(' ', $call))['status'], $call);
    }
});

test('other customers get 404', static function () use ($gateway): void {
    [$owner, $other] = [new Shopper(), new Shopper()];
    [$ebook, $file] = makeEbook();
    $order = $owner->paidOrder($gateway, [$ebook => 1, makeProduct() => 1]);
    $item = Db::value('SELECT id FROM order_items WHERE order_id = ?', [$order['id']]);
    $entitlement = Db::value('SELECT id FROM digital_entitlements WHERE order_id = ?', [$order['id']]);
    $path = "/account/orders/{$order['order_number']}";
    foreach ([
        ['GET', $path], ['GET', "$path/invoice"], ['POST', "$path/cancel", ['reason' => 'x']], ['POST', "$path/reorder"],
        ['POST', "$path/returns", ['order_item_id' => $item, 'qty' => 1, 'reason' => 'x']],
        ['POST', "/orders/{$order['order_number']}/pay"], ['POST', "/orders/{$order['order_number']}/verify-payment"],
        ['POST', "/account/library/$entitlement/files/$file/link"],
        ['PUT', "/account/addresses/$owner->address", ['name' => 'Thief', 'phone' => '9876543210', 'line1' => 'Here', 'city' => 'City', 'state' => 'Delhi', 'pincode' => '110001']],
        ['DELETE', "/account/addresses/$owner->address"],
        ['POST', '/checkout/quote', ['address_id' => $owner->address]],
    ] as $call) {
        if (end($call) === ['address_id' => $owner->address]) {
            $other->fill([makeProduct() => 1]);
        }
        same(404, $other->send(...$call)['status'], "{$call[0]} {$call[1]}");
    }
    same(404, $other->checkout('cod', ['address_id' => $owner->address])['status'], 'ordering to a stranger\'s address');
    same('Shopper', explode(' ', Db::value('SELECT name FROM addresses WHERE id = ?', [$owner->address]))[0]);
    same(200, $owner->send('GET', "$path/invoice")['status']);
    same([], $other->send('GET', '/account/orders')['data']);
});

test('downloads: one use, one count, resumable, bound to the customer', static function () use ($gateway): void {
    [$owner, $other] = [new Shopper(), new Shopper()];
    [$ebook, $file] = makeEbook(['name' => 'Polity e-book']);
    $order = $owner->paidOrder($gateway, [$ebook => 1]);
    $library = $owner->send('GET', '/account/library')['data'][0];
    same(['Polity e-book', 10, 10, [['id' => $file, 'title' => 'Polity notes', 'format' => 'PDF', 'size_bytes' => 26]]], [$library['product']['name'], $library['downloads_left'], $library['max_downloads'], $library['files']]);
    $new = static function () use ($owner, $library, $file): string {
        $reply = $owner->send('POST', "/account/library/{$library['entitlement_id']}/files/$file/link");
        same(200, $reply['status'], json_encode($reply['error']));
        return substr($reply['data']['url'], strlen('/api/v1'));
    };
    $left = static fn (): int => $owner->send('GET', '/account/library')['data'][0]['downloads_left'];

    $url = $new();
    same(10, $left(), 'a link alone costs nothing');
    same([404, 401], [$other->send('GET', $url)['status'], (new Browser())->send('GET', $url)['status']]);
    same([200, 10], [$owner->send('HEAD', $url)['status'], $left()]);
    $reply = $owner->send('GET', $url);
    same([200, 'PDF content, 26 bytes long', 9], [$reply['status'], $reply['response']->content(), $left()]);
    check(!str_contains(json_encode((array) $reply['response']->getHeader('Content-Disposition')), '/ebooks'), 'path leaked');
    same(404, $owner->send('GET', $url)['status'], 'second full download');
    $part = $owner->send('GET', $url, null, ['range' => 'bytes=4-10']);
    same([206, 'content', 9], [$part['status'], $part['response']->content(), $left()], 'resuming is free');
    same(404, $other->send('GET', $url, null, ['range' => 'bytes=4-10'])['status']);
    Db::exec('UPDATE download_tokens SET used_at = NOW() - INTERVAL 61 MINUTE');
    same(404, $owner->send('GET', $url, null, ['range' => 'bytes=4-10'])['status'], 'resume window is over');

    $url = $new();
    same([206, 8], [$owner->send('GET', $url, null, ['range' => 'bytes=0-4'])['status'], $left()], 'a first request with a range counts');
    $url = $new();
    Db::exec('UPDATE download_tokens SET expires_at = NOW() - INTERVAL 1 SECOND WHERE used_at IS NULL');
    same([404, 404, 8], [$owner->send('GET', $url)['status'], $owner->send('GET', $url, null, ['range' => 'bytes=0-'])['status'], $left()], 'expired');

    $url = $new();
    Db::exec('UPDATE digital_entitlements SET download_count = 10 WHERE id = ?', [$library['entitlement_id']]);
    same([409, 409], [$owner->send('GET', $url)['status'], $owner->send('POST', "/account/library/{$library['entitlement_id']}/files/$file/link")['status']]);
    Db::exec('UPDATE digital_entitlements SET download_count = 0 WHERE id = ?', [$library['entitlement_id']]);
    [, $foreign] = makeEbook();
    same(404, $owner->send('POST', "/account/library/{$library['entitlement_id']}/files/$foreign/link")['status'], 'a file of another product');
    PaymentService::refund($order['id'], 19900, 'Refund', 'gateway', null);
    same(404, $owner->send('GET', $url)['status'], 'revoked');
});

test('a digital set opens the files of its members', static function () use ($gateway): void {
    [$set, $own] = makeEbook(['is_combo' => 1]);
    [$member, $file] = makeEbook();
    Db::insert('product_bundle_items', ['bundle_id' => $set, 'product_id' => $member, 'qty' => 1]);
    $shopper = new Shopper();
    $shopper->paidOrder($gateway, [$set => 1]);
    $item = $shopper->send('GET', '/account/library')['data'][0];
    same([$own, $file], array_column($item['files'], 'id'));
    same(200, $shopper->send('POST', "/account/library/{$item['entitlement_id']}/files/$file/link")['status']);
});

test('addresses: one default, limits, validation', static function (): void {
    $shopper = new Shopper();
    $input = ['label' => 'Hostel', 'name' => 'Asha', 'phone' => '+91 98765 43210', 'line1' => 'Room 4', 'city' => 'Kota', 'state' => 'Rajasthan', 'pincode' => '324005', 'is_default' => true];
    $reply = $shopper->send('POST', '/account/addresses', $input);
    same([201, '9876543210', true, null], [$reply['status'], $reply['data']['phone'], $reply['data']['is_default'], $reply['data']['landmark']]);
    $defaults = static fn (): array => array_column(array_filter($shopper->send('GET', '/account/addresses')['data'], static fn (array $a): bool => $a['is_default']), 'id');
    same([$reply['data']['id']], $defaults());
    same(200, $shopper->send('PUT', "/account/addresses/{$reply['data']['id']}", ['is_default' => false] + $input)['status']);
    same(1, count($defaults()));
    same(200, $shopper->send('DELETE', '/account/addresses/' . $defaults()[0])['status']);
    same(1, count($defaults()), 'the other address takes over');
    same(422, $shopper->send('POST', '/account/addresses', ['pincode' => '012345', 'phone' => '12345'] + $input)['status']);
    same('+447911123456', $shopper->send('POST', '/account/addresses', ['phone' => '+44 (0)7911 123456'] + $input)['data']['phone']);
    same('Enter a mobile number with 10 digits.', $shopper->send('POST', '/account/addresses', ['phone' => '+44 7911'] + $input)['error']['fields']['phone']);
});

test('tracking by phone or e-mail, with one answer for every miss', static function () use ($gateway): void {
    $shopper = new Shopper();
    $order = $shopper->paidOrder($gateway, [makeProduct() => 1]);
    $track = static fn (string $contact, ?string $number = null): array => (new Browser())->send('POST', '/orders/track', ['order_number' => $number ?? $order['order_number'], 'contact' => $contact]);
    $found = $track('+91 98765-43210');
    same([200, 'City', ['pending_payment', 'placed']], [$found['status'], $found['data']['ship_city'], array_column($found['data']['events'], 'status')]);
    same(200, $track(strtoupper($shopper->email))['status']);
    same([$track('9999999999')['error']], [$track('9876543210', 'GIMT9')['error']]);
    same([404, 404], [$track('43210')['status'], $track('other@example.com')['status']]);
    Db::update('orders', ['contact_phone' => '+447911123456'], ['id' => $order['id']]);
    same([200, 200, 200, 404, 404], array_map(static fn (string $contact): int => $track($contact)['status'], ['+44 7911 123456', '0044 7911123456', '07911 123456', '+1 7911123456', '1123456']));
    Db::update('orders', ['contact_phone' => '9876543210'], ['id' => $order['id']]);
    $private = ['address', 'contact_email', 'contact_phone', 'contact_name', 'invoice_number', 'subtotal'];
    same([], array_intersect($private, array_keys($found['data'])));
    for ($i = 0; $i < 20 && $track('x@example.com')['status'] !== 429; $i++);
    same(429, $track('9876543210')['status'], 'rate limit');
    Db::exec('DELETE FROM rate_limits');
});

test('returns: window, quantities, restock once, status', static function () use ($deliver): void {
    $shopper = new Shopper();
    [$book, $final] = [makeProduct(['stock_qty' => 5]), makeProduct(['is_returnable' => 0])];
    $order = $shopper->order([$book => 3, $final => 1], 'cod');
    [$item, $fixed] = Db::column('SELECT id FROM order_items WHERE order_id = ? ORDER BY id', [$order['id']]);
    $path = "/account/orders/{$order['order_number']}/returns";
    $ask = static fn (int $id, int $qty): array => $shopper->send('POST', $path, ['order_item_id' => $id, 'qty' => $qty, 'reason' => 'Damaged']);
    same(409, $ask($item, 1)['status'], 'not delivered');
    $deliver($order);
    same([409, 422, 422], [$ask($fixed, 1)['status'], $ask($item, 4)['status'], $ask(999999, 1)['status']]);
    $first = $ask($item, 2);
    same([201, 'requested', 'Test product'], [$first['status'], $first['data']['status'], substr($first['data']['item_name'], 0, 12)]);
    same(422, $ask($item, 2)['status'], 'only one is left');
    $id = $first['data']['id'];
    throws('conflict', static fn () => ReturnService::update($id, 'received', null, true, null));
    ReturnService::update($id, 'approved', 'Send it back', false, null);
    $mail = Db::one('SELECT to_email, subject, html FROM email_outbox ORDER BY id DESC LIMIT 1');
    same([$order['contact_email'], "Your return for order {$order['order_number']} is approved", true, true], [$mail['to_email'], $mail['subject'], str_contains($mail['html'], 'Send it back'), str_contains($mail['html'], 'Test product')], 'the customer hears of the decision');
    ReturnService::update($id, 'received', null, true, null);
    ReturnService::update($id, 'received', 'Counted again', true, null);
    same([4, 2], [stockOf($book), Db::value('SELECT returned_qty FROM order_items WHERE id = ?', [$item])]);
    throws('conflict', static fn () => ReturnService::update($id, 'refunded', null, false, null));
    PaymentService::refund($order['id'], ReturnService::refundValue('240.00', 3, 2), 'Return', 'manual', null);
    ReturnService::update($id, 'refunded', null, false, null);
    $detail = $shopper->send('GET', "/account/orders/{$order['order_number']}")['data'];
    same(['delivered', 'refunded', 160, 'Counted again', true], [$detail['status'], $detail['returns'][0]['status'], $detail['refunded_total'], $detail['returns'][0]['admin_note'], $detail['items'][0]['can_return']]);
    $second = $ask($item, 1)['data']['id'];
    ReturnService::update($second, 'approved', 'Send it on Monday', false, null);
    ReturnService::update($second, 'rejected', null, false, null);
    $mail = Db::one('SELECT subject, html FROM email_outbox ORDER BY id DESC LIMIT 1');
    same(["About your return for order {$order['order_number']}", false], [$mail['subject'], str_contains($mail['html'], 'Monday')], 'the message of the approval is no reason');
    Db::exec('UPDATE orders SET delivered_at = NOW() - INTERVAL 8 DAY WHERE id = ?', [$order['id']]);
    same(409, $ask($item, 1)['status'], 'the window is over');

    $whole = $shopper->order([$book => 1], 'cod');
    $deliver($whole);
    $one = $shopper->send('POST', "/account/orders/{$whole['order_number']}/returns", ['order_item_id' => Db::value('SELECT id FROM order_items WHERE order_id = ?', [$whole['id']]), 'qty' => 1, 'reason' => 'Damaged'])['data']['id'];
    ReturnService::update($one, 'approved', null, false, null);
    ReturnService::update($one, 'received', null, false, null);
    same(['returned', 3], [orderRow($whole['order_number'])['status'], stockOf($book)], 'everything is back; no restock was asked for');
});

test('wishlist and account overview', static function () use ($gateway): void {
    $shopper = new Shopper();
    [$a, $b, $hidden] = [makeProduct(), makeProduct(), makeProduct(['status' => 'draft'])];
    same([$a], $shopper->send('PUT', "/wishlist/$a")['data']['ids']);
    same([$b, $a], array_values(array_intersect([$b, $a], $shopper->send('POST', '/wishlist/merge', ['ids' => [$b, $a, $hidden, 999999]])['data']['ids'])));
    same([404, 2], [$shopper->send('PUT', "/wishlist/$hidden")['status'], count($shopper->send('GET', '/wishlist')['data'])]);
    same([$b], $shopper->send('DELETE', "/wishlist/$a")['data']['ids']);
    [$ebook] = makeEbook();
    $shopper->paidOrder($gateway, [$ebook => 1]);
    $shopper->order([$a => 1], 'cod');
    $overview = $shopper->send('GET', '/account')['data'];
    same([2, 1, 1, 1, 2], [$overview['order_count'], $overview['active_order_count'], $overview['wishlist_count'], $overview['library_count'], count($overview['recent_orders'])]);
    $list = $shopper->send('GET', '/account/orders?status=delivered');
    same([1, 1, 'delivered'], [count($list['data']), $list['meta']['total'], $list['data'][0]['status']]);
});
