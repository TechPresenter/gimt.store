<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Support\Auth;
use Gimt\Support\Settings;

require_once __DIR__ . '/admin_ops_fixtures.php';

$admin = signIn('manager');
$buyer = signIn('customer', Auth::STORE, ['name' => 'Order Buyer']);
$buyerId = userOf($buyer);
$new = static function (array $values = [], int $qty = 2, string $type = 'physical') use ($buyerId): array {
    $product = makeProduct(['type' => $type, 'stock_qty' => 10, 'price' => '100.00']);
    $id = makeOrder($buyerId, [[$product, '100.00', $qty, '18', '9608', '60.00', '0']], $values);
    $paid = ($values['payment_status'] ?? 'unpaid') === 'paid';
    Db::insert('payments', ['order_id' => $id, 'gateway' => $paid ? 'simulator' : 'cod', 'gateway_order_id' => "PAY$id", 'amount' => Db::value('SELECT grand_total FROM orders WHERE id = ?', [$id]), 'status' => $paid ? 'success' : 'pending']);
    return [$id, $product];
};
$online = ['payment_method' => 'cashfree', 'payment_status' => 'paid', 'invoice_number' => null];
$stock = static fn (int $product): int => Db::value('SELECT stock_qty FROM products WHERE id = ?', [$product]);
$post = static fn (string $path, array $body = []): array => $admin->send('POST', "/admin$path", $body);

test('an order walks through every step to a paid delivery', static function () use ($new, $post, $admin): void {
    [$id] = $new();
    $detail = $admin->send('GET', "/admin/orders/$id")['data'];
    same([['processing', 'cancelled'], 0, 'unpaid', 200], [$detail['next_statuses'], $detail['refundable_amount'], $detail['payment_status'], $detail['grand_total']]);
    same(409, $post("/orders/$id/status", ['status' => 'packed'])['status'], 'no jumping ahead');
    same(409, $post("/orders/$id/ship", ['courier' => 'Delhivery', 'tracking_number' => 'T1'])['status'], 'not packed yet');
    $processing = $post("/orders/$id/status", ['status' => 'processing', 'message' => 'On it'])['data'];
    check($processing['invoice_number'] !== null, 'a cash order gets its invoice number');
    same(200, $admin->send('GET', "/admin/orders/$id/invoice")['status']);
    $post("/orders/$id/status", ['status' => 'packed', 'notify' => false]);
    $shipped = $post("/orders/$id/ship", ['courier' => 'Delhivery', 'tracking_number' => 'T1', 'eta' => date('Y-m-d', time() + 86400)])['data'];
    same(['shipped', 'Delhivery', 'T1'], [$shipped['status'], $shipped['shipments'][0]['courier'], $shipped['shipments'][0]['tracking_number']]);

    $shipment = $admin->send('GET', '/admin/shipments?q=T1')['data'][0];
    same([$id, 'shipped', 'Hisar'], [$shipment['order_id'], $shipment['status'], $shipment['city']]);
    same('in_transit', $admin->send('PATCH', "/admin/shipments/{$shipment['id']}", ['status' => 'in_transit'])['data']['status']);
    $delivered = $admin->send('PATCH', "/admin/shipments/{$shipment['id']}", ['status' => 'delivered'])['data'];
    check($delivered['status'] === 'delivered' && $delivered['delivered_at'] !== null, 'the shipment is delivered');
    same(409, $admin->send('PATCH', "/admin/shipments/{$shipment['id']}", ['status' => 'failed'])['status']);
    $done = $admin->send('GET', "/admin/orders/$id")['data'];
    same(['delivered', 'paid', 200, 'success'], [$done['status'], $done['payment_status'], $done['refundable_amount'], $done['payments'][0]['status']]);
    same(['On it', 'Manager'], [$done['timeline'][0]['message'], strtok($done['timeline'][0]['by'], ' ')]);
    same(6, Db::value("SELECT COUNT(*) FROM audit_logs WHERE (entity = 'order' AND entity_id = ?) OR (entity = 'shipment' AND entity_id = ?)", [$id, $shipment['id']]) + 1, 'every change is in the audit log');
});

test('a parcel goes back to where it was sent from, or to the store', static function () use ($new, $admin): void {
    [$id] = $new();
    $sender = static fn (): array => $admin->send('GET', "/admin/orders/$id")['data']['sender'];
    Settings::update(['store_name' => 'GIMT.Store', 'support_phone' => '+91 96254 46477', 'address' => ['line1' => 'Office 1', 'city' => 'Mumbai', 'state' => 'Maharashtra', 'pincode' => '400063']]);
    $office = $sender();
    same(['GIMT.Store', '+91 96254 46477', 'Office 1', '', 'Mumbai', '400063'], [$office['name'], $office['phone'], $office['line1'], $office['line2'], $office['city'], $office['pincode']]);
    Settings::update(['dispatch' => ['phone' => '9876543210', 'line1' => 'Level 3', 'line2' => 'Sector 62', 'city' => 'Noida', 'state' => 'Uttar Pradesh', 'pincode' => '201309']]);
    same(['name' => 'GIMT.Store', 'phone' => '9876543210', 'line1' => 'Level 3', 'line2' => 'Sector 62', 'city' => 'Noida', 'state' => 'Uttar Pradesh', 'pincode' => '201309'], $sender());
    check(!str_contains(json_encode(Settings::site()), 'Noida'), 'visitors do not get the dispatch address');
    same('Mumbai', Settings::get('address.city'));
    Settings::update(['dispatch' => ['phone' => '', 'line1' => '', 'line2' => '', 'city' => '', 'state' => '', 'pincode' => '']]);
});

test('cancelling returns the stock once and asks for a refund', static function () use ($new, $post, $online, $stock): void {
    [$id, $product] = $new($online);
    same(422, $post("/orders/$id/cancel")['status'], 'a reason is needed');
    $cancelled = $post("/orders/$id/cancel", ['reason' => 'Customer called'])['data'];
    same(['cancelled', 'Customer called', 12, [], 200], [$cancelled['status'], $cancelled['cancel_reason'], $stock($product), $cancelled['next_statuses'], $cancelled['refundable_amount']]);
    same([409, 12], [$post("/orders/$id/cancel", ['reason' => 'Again'])['status'], $stock($product)]);
});

test('refunds never exceed what was paid', static function () use ($new, $post, $online): void {
    [$id] = $new($online);
    $refund = static fn (float $amount, string $mode = 'gateway'): array => $post("/orders/$id/refund", ['amount' => $amount, 'reason' => 'Damaged', 'mode' => $mode]);
    same([422, 422, 422], [$refund(200.01)['status'], $refund(0)['status'], $refund(-5)['status']]);
    $part = $refund(50.5)['data'];
    same(['partially_refunded', 50.5, 149.5, 'success'], [$part['payment_status'], $part['refunded_total'], $part['refundable_amount'], $part['refunds'][0]['status']]);
    same(422, $refund(149.51)['status']);
    $full = $refund(149.5, 'manual')['data'];
    same(['refunded', 0, 2, 'manual'], [$full['payment_status'], $full['refundable_amount'], count($full['refunds']), $full['refunds'][0]['mode']]);
    same(422, $refund(1)['status']);
    [$unpaid] = $new();
    same(422, $post("/orders/$unpaid/refund", ['amount' => 10, 'reason' => 'x', 'mode' => 'manual'])['status'], 'nothing was paid');
});

test('refunding needs the payments permission, not the orders one', static function () use ($new, $online): void {
    [$id] = $new($online);
    same(403, signIn('orders')->send('POST', "/admin/orders/$id/refund", ['amount' => 1, 'reason' => 'x', 'mode' => 'manual'])['status']);
    same(200, signIn('accounts')->send('POST', "/admin/orders/$id/refund", ['amount' => 1, 'reason' => 'x', 'mode' => 'manual'])['status']);
});

test('bulk changes skip orders that cannot move', static function () use ($new, $post): void {
    [[$first], [$second], [$packed]] = [$new(), $new(), $new(['status' => 'packed'])];
    $answer = $post('/orders/bulk-status', ['ids' => [$first, $second, $packed, 999_999], 'status' => 'processing'])['data'];
    same([2, 1], [$answer['updated'], count($answer['skipped'])]);
    same(Db::value('SELECT order_number FROM orders WHERE id = ?', [$packed]), $answer['skipped'][0]['order_number']);
    same(422, $post('/orders/bulk-status', ['ids' => [$first], 'status' => 'cancelled'])['status']);
});

test('the list filters, counts per status and pages', static function () use ($admin, $buyerId): void {
    $list = $admin->send('GET', '/admin/orders?payment_method=cod&per_page=2&page=2');
    $expected = Db::pairs("SELECT status, COUNT(*) FROM orders WHERE payment_method = 'cod' GROUP BY status");
    same(array_sum($expected), $list['meta']['status_counts']['all']);
    foreach ($expected as $status => $count) {
        same($count, $list['meta']['status_counts'][$status], $status);
    }
    same([10, 2, $list['meta']['total']], [count($list['meta']['status_counts']), count($list['data']), $list['meta']['status_counts']['all']]);
    $packed = $admin->send('GET', '/admin/orders?payment_method=cod&status=packed');
    same([$expected['packed'], $list['meta']['status_counts']], [$packed['meta']['total'], $packed['meta']['status_counts']]);
    $number = Db::value('SELECT order_number FROM orders WHERE user_id = ? ORDER BY id LIMIT 1', [$buyerId]);
    same([1, $number], (static fn (array $a): array => [$a['meta']['total'], $a['data'][0]['order_number']])($admin->send('GET', "/admin/orders?q=$number&from=" . date('Y-m-d') . '&to=' . date('Y-m-d'))));
});

test('a return goes from request to stock', static function () use ($new, $admin, $buyerId, $stock, $post): void {
    [$id, $product] = $new(['status' => 'delivered', 'payment_status' => 'paid', 'delivered_at' => date('Y-m-d H:i:s')], 3);
    Db::update('payments', ['status' => 'success'], ['order_id' => $id]);
    $item = Db::value('SELECT id FROM order_items WHERE order_id = ?', [$id]);
    $return = Db::insert('return_requests', ['order_id' => $id, 'order_item_id' => $item, 'user_id' => $buyerId, 'qty' => 2, 'reason' => 'Damaged']);
    $row = $admin->send('GET', '/admin/returns?status=requested')['data'][0];
    same([$return, 200, 'requested'], [$row['id'], $row['refund_value'], $row['status']]);
    same('approved', $post("/returns/$return", ['status' => 'approved'])['data']['status']);
    $received = $post("/returns/$return", ['status' => 'received', 'restock' => true, 'admin_note' => 'Box open'])['data'];
    same(['received', 'Box open', 12, 2], [$received['status'], $received['admin_note'], $stock($product), Db::value('SELECT returned_qty FROM order_items WHERE id = ?', [$item])]);
    $post("/returns/$return", ['status' => 'received', 'restock' => true]);
    same(12, $stock($product), 'restocked once');
});

test('payments can be listed and checked again', static function () use ($admin, $new, $online): void {
    [$id] = $new($online);
    $payment = $admin->send('GET', "/admin/payments?q=PAY$id&status=success&gateway=simulator")['data'][0];
    same([200, 'success'], [$payment['amount'], $admin->send('POST', "/admin/payments/{$payment['id']}/sync")['data']['status']]);
    check($admin->send('GET', '/admin/refunds?mode=manual')['meta']['total'] >= 1, 'refunds are listed');
});

test('blocking a customer logs them out; staff are out of reach', static function () use ($admin, $buyer, $buyerId): void {
    $row = $admin->send('GET', '/admin/customers?q=order+buyer&sort=spent')['data'][0];
    $counted = Db::one("SELECT COUNT(*) AS n, SUM(grand_total - refunded_total) AS spent FROM orders WHERE user_id = ? AND IF(payment_method = 'cod', status <> 'cancelled', payment_status IN ('paid', 'partially_refunded', 'refunded'))", [$buyerId]);
    same([$counted['n'], (float) $counted['spent']], [$row['order_count'], (float) $row['total_spent']]);
    same($buyerId, $buyer->send('GET', '/auth/me')['data']['user']['id']);
    $blocked = $admin->send('PATCH', "/admin/customers/$buyerId", ['status' => 'blocked', 'admin_note' => 'Fraud'])['data'];
    same(['blocked', 'Fraud', null], [$blocked['status'], $blocked['admin_note'], $buyer->send('GET', '/auth/me')['data']['user']]);
    same('blocked', $admin->send('PATCH', "/admin/customers/$buyerId", ['admin_note' => 'Checked'])['data']['status'], 'a note alone keeps the status');
    $support = signIn('support');
    same(404, $support->send('PATCH', '/admin/customers/' . userOf($admin), ['status' => 'blocked'])['status']);
});

test('reviews change the product rating when moderated', static function () use ($admin, $buyerId): void {
    $product = makeProduct();
    $review = Db::insert('reviews', ['product_id' => $product, 'user_id' => $buyerId, 'author_name' => 'Asha', 'rating' => 4, 'is_verified' => 1]);
    $rating = static fn (): array => array_values(Db::one('SELECT rating_avg, rating_count FROM products WHERE id = ?', [$product]));
    same(422, $admin->send('PATCH', "/admin/reviews/$review", ['is_featured' => true])['status'], 'not while it is pending');
    $saved = $admin->send('PATCH', "/admin/reviews/$review", ['status' => 'approved', 'is_featured' => true, 'admin_reply' => 'Thank you'])['data'];
    same(['approved', true, 'Thank you', ['4.00', 1]], [$saved['status'], $saved['is_featured'], $saved['admin_reply'], $rating()]);
    same([false, ['0.00', 0]], [$admin->send('PATCH', "/admin/reviews/$review", ['status' => 'rejected'])['data']['is_featured'], $rating()]);
    $admin->send('PATCH', "/admin/reviews/$review", ['status' => 'approved']);
    same([200, ['0.00', 0]], [$admin->send('DELETE', "/admin/reviews/$review")['status'], $rating()]);
});

test('a quotation is stored and mailed once', static function () use ($admin): void {
    $quote = Db::insert('bulk_quotes', ['quote_number' => 'BQ-OPS', 'institution_name' => 'City School', 'institution_type' => 'School', 'contact_name' => 'Ravi', 'email' => 'ravi@ops.test', 'phone' => '9876543210', 'city' => 'Hisar', 'state' => 'Haryana', 'requirement' => 'Books']);
    Db::insert('bulk_quote_items', ['quote_id' => $quote, 'description' => 'Old line', 'qty' => 5]);
    $send = static fn (array $change = []): array => $admin->send('POST', "/admin/bulk-quotes/$quote/send", $change + ['quoted_amount' => 12500.5, 'quote_message' => "Dear Ravi,\nplease see below.", 'quote_valid_until' => date('Y-m-d', time() + 86400 * 7)]);
    same(422, $admin->send('PATCH', "/admin/bulk-quotes/$quote", ['status' => 'accepted'])['status'], 'nothing quoted yet');
    same(422, $send(['quote_valid_until' => '2020-01-01'])['status']);
    same(422, $send(['items' => [['product_id' => 999_999, 'description' => 'x', 'qty' => 1]]])['status']);
    same('Old line', $send()['data']['items'][0]['description'], 'lines stay when none are sent');
    $sent = $send(['items' => [['description' => 'Class 10 set', 'qty' => 50, 'quoted_price' => 250.01]]])['data'];
    same(['quoted', 12500.5, [250.01]], [$sent['status'], $sent['quoted_amount'], array_column($sent['items'], 'quoted_price')]);
    $mails = Db::column("SELECT html FROM email_outbox WHERE to_email = 'ravi@ops.test'");
    check(count($mails) === 2 && str_contains($mails[1], '₹12,500.50') && str_contains($mails[1], 'Class 10 set'), 'the mail shows the quotation');
    $admin->send('PATCH', "/admin/bulk-quotes/$quote", ['status' => 'accepted']);
    same(409, $send()['status'], 'an accepted quotation is final');
});

test('messages and subscribers', static function () use ($admin): void {
    $message = Db::insert('contact_messages', ['name' => 'V', 'email' => 'v@ops.test', 'subject' => 'Hello', 'message' => '100% true']);
    same(1, $admin->send('GET', '/admin/messages?q=' . urlencode('100%'))['meta']['total']);
    same(['replied', 'Called'], array_values(array_intersect_key($admin->send('PATCH', "/admin/messages/$message", ['status' => 'replied', 'admin_note' => 'Called'])['data'], ['status' => 1, 'admin_note' => 1])));
    $subscriber = Db::insert('newsletter_subscribers', ['email' => 'news@ops.test', 'name' => 'Asha', 'unsubscribe_token' => str_repeat('a', 40), 'source' => 'footer']);
    same([['news@ops.test'], ['Asha']], [array_column($rows = csvRows($admin, '/admin/subscribers?q=asha&format=csv'), 'E-mail'), array_column($rows, 'Name')]);
    same([200, 0], [$admin->send('DELETE', "/admin/subscribers/$subscriber")['status'], $admin->send('GET', '/admin/subscribers?q=news')['meta']['total']]);
});

test('shipping methods and PIN code rules', static function () use ($admin): void {
    Db::exec('UPDATE shipping_methods SET is_active = 0'); // left over from other files
    $method = ['code' => 'standard', 'name' => 'Standard', 'base_charge' => 49.5, 'base_weight_grams' => 1000, 'per_500g_charge' => 20, 'free_above' => 499, 'eta_min_days' => 3, 'eta_max_days' => 6, 'is_active' => true];
    $saved = $admin->send('POST', '/admin/shipping/methods', $method)['data'];
    same([49.5, 499, true], [$saved['base_charge'], $saved['free_above'], $saved['is_active']]);
    same([409, 422, 422, 409], [
        $admin->send('PUT', "/admin/shipping/methods/{$saved['id']}", ['is_active' => false] + $method)['status'],
        $admin->send('PUT', "/admin/shipping/methods/{$saved['id']}", ['code' => 'other'] + $method)['status'],
        $admin->send('POST', '/admin/shipping/methods', ['code' => 'fast', 'eta_max_days' => 1] + $method)['status'],
        $admin->send('DELETE', "/admin/shipping/methods/{$saved['id']}")['status'],
    ]);
    $rule = $admin->send('POST', '/admin/shipping/pincodes', ['prefix' => '194', 'label' => 'Ladakh', 'is_serviceable' => true, 'cod_available' => false, 'extra_charge' => 80, 'extra_days' => 4]);
    same([201, 80, false], [$rule['status'], $rule['data']['extra_charge'], $rule['data']['cod_available']]);
    same([422, 422], [$admin->send('POST', '/admin/shipping/pincodes', ['prefix' => '194'])['status'], $admin->send('POST', '/admin/shipping/pincodes', ['prefix' => '0123'])['status']]);
    same(200, $admin->send('DELETE', "/admin/shipping/pincodes/{$rule['data']['id']}")['status']);
});

test('a parcel that failed once is delivered with its order', static function () use ($new, $post, $admin): void {
    foreach (['shipment', 'order'] as $way) {
        [$order] = $new(['status' => 'packed']);
        $post("/orders/$order/ship", ['courier' => 'Delhivery', 'tracking_number' => "TRY-$way"]);
        $parcel = $admin->send('GET', "/admin/shipments?q=TRY-$way")['data'][0]['id'];
        same('failed', $admin->send('PATCH', "/admin/shipments/$parcel", ['status' => 'failed'])['data']['status']);
        if ($way === 'shipment') {
            same('delivered', $admin->send('PATCH', "/admin/shipments/$parcel", ['status' => 'delivered'])['data']['status']);
        } else {
            $post("/orders/$order/status", ['status' => 'out_for_delivery']);
            same('out_for_delivery', Db::value('SELECT status FROM shipments WHERE id = ?', [$parcel]));
            $post("/orders/$order/status", ['status' => 'delivered']);
        }
        $row = Db::one('SELECT status, delivered_at FROM shipments WHERE id = ?', [$parcel]);
        same(['delivered', true], [$row['status'], $row['delivered_at'] !== null], $way);
    }
});
