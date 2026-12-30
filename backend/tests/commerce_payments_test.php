<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\Settings;

require_once __DIR__ . '/commerce_support.php';

$gateway = shop();
$notices = static fn (array $order): int => Db::value('SELECT COUNT(*) FROM notifications WHERE link = ?', ["/admin/orders/{$order['id']}"]);

test('paying online: session, webhook and browser together confirm once', static function () use ($gateway): void {
    $shopper = new Shopper();
    [$ebook] = makeEbook();
    $book = makeProduct(['stock_qty' => 5, 'price' => '100.00']);
    makeCoupon('PAY10');
    $shopper->fill([$book => 1, $ebook => 1], 'PAY10');
    $reply = $shopper->checkout();
    same([200, 'cashfree', 'production', 318.1], [$reply['status'], $reply['data']['payment']['gateway'], $reply['data']['payment']['mode'], $reply['data']['payment']['amount']]);
    $number = $reply['data']['order_number'];
    $order = orderRow($number);
    same(['pending_payment', 'unpaid', 31810, 'session-' . "$number-1"], [$order['status'], $order['payment_status'], $gateway->orders["$number-1"]['amount'], $reply['data']['payment']['payment_session_id']]);
    same([2, 0, 0], [count($shopper->send('GET', '/cart')['data']['items']), count($shopper->send('GET', '/account/library')['data']), Db::value("SELECT used_count FROM coupons WHERE code = 'PAY10'")]);
    same(['status' => 'unpaid', 'order_status' => 'pending_payment'], $shopper->send('POST', "/orders/$number/verify-payment")['data']);

    $shopper->fill([$later = makeProduct() => 1, $book => 1]);
    $gateway->pay("$number-1", 318.10);
    same(200, webhook(paymentEvent("$number-1", 318.10))['status']);
    same(['status' => 'paid', 'order_status' => 'placed'], $shopper->send('POST', "/orders/$number/verify-payment")['data']);
    same(200, webhook(paymentEvent("$number-1", 318.10), time: time() - 5)['status']);
    $payment = Db::one('SELECT * FROM payments WHERE order_id = ?', [$order['id']]);
    same(false, OrderService::markPaid($order['id'], $payment['id'], ['amount' => 31810, 'currency' => 'INR']));
    $order = orderRow($number);
    same(['success', 'upi', true, null], [$payment['status'], $payment['method'], $order['invoice_number'] !== null, $order['expires_at']]);
    same([1, 1, 1, 4, 1], [
        Db::value('SELECT COUNT(*) FROM digital_entitlements WHERE order_id = ?', [$order['id']]),
        Db::value('SELECT COUNT(*) FROM coupon_redemptions WHERE order_id = ?', [$order['id']]),
        Db::value("SELECT used_count FROM coupons WHERE code = 'PAY10'"),
        stockOf($book),
        Db::value('SELECT sold_count FROM products WHERE id = ?', [$book]),
    ]);
    $cart = $shopper->send('GET', '/cart')['data'];
    same([[$book, 1], [$later, 1]], array_map(static fn (array $i): array => [$i['product']['id'], $i['qty']], $cart['items']), 'products added after the order must stay in the cart');
    same(null, $cart['coupon']);
    same(3, Db::value('SELECT COUNT(*) FROM email_outbox WHERE to_email = ?', [$shopper->email]));
    same(409, $shopper->send('POST', "/orders/$number/pay")['status'], 'already paid');
});

test('webhooks: signature, age, duplicates, unknown orders, disagreement with the gateway', static function () use ($gateway): void {
    $shopper = new Shopper();
    $order = $shopper->order([makeProduct() => 1]);
    $id = "{$order['order_number']}-1";
    $event = paymentEvent($id, (float) $order['grand_total']);
    same([401, 401, 401], [webhook($event, 'bm9wZQ==')['status'], webhook($event, '')['status'], webhook($event, null, time() - 90000)['status']]);
    same(0, Db::value('SELECT COUNT(*) FROM payment_webhooks WHERE gateway_order_id = ?', [$id]));
    same(200, webhook(paymentEvent('UNKNOWN-1', 10))['status']);

    $sent = time() - 10; // the same for every delivery, or a new second makes it another event
    same(503, webhook($event, null, $sent)['status'], 'the gateway says it is still open, so Cashfree must send it again');
    same('unpaid', orderRow($order['order_number'])['payment_status']);
    $gateway->pay($id, (float) $order['grand_total']);
    same([200, null], [webhook($event, null, $sent)['status'], Db::value("SELECT error FROM payment_webhooks WHERE gateway_order_id = ? AND processed_at IS NOT NULL", [$id])], 'the repeated delivery is processed');
    same('paid', orderRow($order['order_number'])['payment_status']);
    same(true, webhook($event, null, $sent)['data']['duplicate']);
    same(1, Db::value('SELECT COUNT(*) FROM payment_webhooks WHERE gateway_order_id = ?', [$id]));
});

test('while the gateway cannot be reached the signed webhook decides', static function () use ($gateway): void {
    $shopper = new Shopper();
    $order = $shopper->order([makeProduct() => 1]);
    $id = "{$order['order_number']}-1";
    $gateway->down = true;
    same('payment_error', $shopper->send('POST', "/orders/{$order['order_number']}/verify-payment")['error']['code']);
    webhook(paymentEvent($id, 1.0));
    same('unpaid', orderRow($order['order_number'])['payment_status'], 'wrong amount');
    same(200, webhook(paymentEvent($id, (float) $order['grand_total']))['status']);
    same('paid', orderRow($order['order_number'])['payment_status']);

    $shopper->fill([$book = makeProduct(['stock_qty' => 3]) => 1]);
    $key = ['idempotency_key' => 'gateway-down-123456', 'expected_total' => 129];
    $reply = $shopper->checkout('cashfree', $key);
    same([502, 2], [$reply['status'], stockOf($book)]);
    $number = $reply['error']['order_number'];
    $gateway->down = false;
    same("session-$number-1", $shopper->checkout('cashfree', $key)['data']['payment']['payment_session_id'], 'the same key goes on with the same order');
    same([1, 2], [Db::value('SELECT COUNT(*) FROM payments WHERE order_id = ?', [orderRow($number)['id']]), stockOf($book)]);
});

test('a wrong amount or currency never confirms an order', static function () use ($gateway, $notices): void {
    foreach ([[1.0, 'INR'], [129.0, 'USD'], [129.01, 'INR']] as [$amount, $currency]) {
        $shopper = new Shopper();
        $order = $shopper->order([makeProduct() => 1]);
        same('129.00', $order['grand_total']);
        $gateway->pay("{$order['order_number']}-1", $amount, $currency);
        same('unpaid', $shopper->send('POST', "/orders/{$order['order_number']}/verify-payment")['data']['status']);
        $shopper->send('POST', "/orders/{$order['order_number']}/verify-payment");
        same(['pending_payment', null, 1], [orderRow($order['order_number'])['status'], orderRow($order['order_number'])['invoice_number'], $notices($order)]);
    }
});

test('a failed payment can be tried again', static function () use ($gateway): void {
    $shopper = new Shopper();
    $order = $shopper->order([makeProduct() => 1]);
    $number = $order['order_number'];
    $gateway->pay("$number-1", 129, state: 'failed');
    same('failed', $shopper->send('POST', "/orders/$number/verify-payment")['data']['status']);
    $detail = $shopper->send('GET', "/account/orders/$number")['data'];
    same([true, 'The payment did not go through. Declined by the bank.'], [$detail['can_pay'], $detail['events'][1]['message']]);
    same("session-$number-1", $shopper->send('POST', "/orders/$number/pay")['data']['payment_session_id']);
    same('unpaid', $shopper->send('POST', "/orders/$number/verify-payment")['data']['status'], 'the old failure must not count for the new try');
    $gateway->states["$number-1"] = ['state' => 'closed', 'payment' => null];
    same("session-$number-2", $shopper->send('POST', "/orders/$number/pay")['data']['payment_session_id'], 'a closed session is replaced');
    $gateway->pay("$number-2", 129);
    same('paid', $shopper->send('POST', "/orders/$number/verify-payment")['data']['status']);
});

test('expiry, and payments that arrive after it', static function () use ($gateway, $notices): void {
    $shopper = new Shopper();
    $rare = makeProduct(['stock_qty' => 1]);
    $expire = static function (array $order): void {
        Db::exec('UPDATE orders SET expires_at = NOW() - INTERVAL 1 SECOND WHERE id = ?', [$order['id']]);
        same(1, OrderService::expireUnpaid());
        same(0, OrderService::expireUnpaid());
    };
    $late = $shopper->order([$rare => 1]);
    same([0, 0], [stockOf($rare), OrderService::expireUnpaid()]);
    $expire($late);
    same(['cancelled', 1, 1], [orderRow($late['order_number'])['status'], orderRow($late['order_number'])['stock_released'], stockOf($rare)]);
    same(409, $shopper->send('POST', "/orders/{$late['order_number']}/pay")['status']);

    $gateway->pay("{$late['order_number']}-1", 129);
    same(200, webhook(paymentEvent("{$late['order_number']}-1", 129))['status']);
    $row = orderRow($late['order_number']);
    same(['placed', 'paid', 0, null, 0], [$row['status'], $row['payment_status'], $row['stock_released'], $row['cancel_reason'], stockOf($rare)], 'stock was free, so the order is on again');
    OrderService::cancel($row['id'], 'No longer needed', $shopper->id);
    same([1, 129_00], [stockOf($rare), PaymentService::refundable($row['id'])]);

    $second = $shopper->order([$rare => 1]);
    $expire($second);
    (new Shopper())->order([$rare => 1], 'cod');
    $gateway->pay("{$second['order_number']}-1", 129);
    webhook(paymentEvent("{$second['order_number']}-1", 129));
    $row = orderRow($second['order_number']);
    same(['cancelled', 'paid', null, 0, 1], [$row['status'], $row['payment_status'], $row['invoice_number'], stockOf($rare), $notices($row)], 'sold out meanwhile: refund');

    Db::delete('carts', ['user_id' => $shopper->id]);
    $third = $shopper->order([$book = makeProduct(['stock_qty' => 4]) => 1]);
    OrderService::cancel($third['id'], 'Do not want it', $shopper->id);
    $gateway->pay("{$third['order_number']}-1", 129);
    same('paid', PaymentService::syncOrder($third['id']));
    same(['cancelled', 4, 129_00], [orderRow($third['order_number'])['status'], stockOf($book), PaymentService::refundable($third['id'])], 'an order the customer cancelled stays cancelled');

    Db::delete('carts', ['user_id' => $shopper->id]);
    $paidInTime = $shopper->order([makeProduct() => 1]);
    $gateway->pay("{$paidInTime['order_number']}-1", 129);
    Db::exec('UPDATE orders SET expires_at = NOW() - INTERVAL 1 SECOND WHERE id = ?', [$paidInTime['id']]);
    same([0, 'placed'], [OrderService::expireUnpaid(), orderRow($paidInTime['order_number'])['status']], 'cron asks the gateway first');
});

test('refunds never exceed what was paid', static function () use ($gateway): void {
    $shopper = new Shopper();
    [$ebook] = makeEbook();
    $order = $shopper->paidOrder($gateway, [$ebook => 1]);
    same(['delivered', '199.00'], [$order['status'], $order['grand_total']]);
    throws('validation_failed', static fn () => PaymentService::refund($order['id'], 19901, 'Too much', 'gateway', null));
    throws('validation_failed', static fn () => PaymentService::refund($order['id'], 0, 'Nothing', 'gateway', null));
    PaymentService::refund($order['id'], 5000, 'Goodwill', 'gateway', null);
    $row = orderRow($order['order_number']);
    same(['partially_refunded', '50.00', 14900, 1], [$row['payment_status'], $row['refunded_total'], PaymentService::refundable($order['id']), count($shopper->send('GET', '/account/library')['data'])]);

    $gateway->refundState = 'pending';
    $pending = PaymentService::refund($order['id'], 14900, 'Rest', 'gateway', null);
    throws('validation_failed', static fn () => PaymentService::refund($order['id'], 1, 'One paisa more', 'manual', null));
    same(['partially_refunded', '50.00'], [orderRow($order['order_number'])['payment_status'], orderRow($order['order_number'])['refunded_total']]);
    $ref = Db::value('SELECT refund_ref FROM refunds WHERE id = ?', [$pending]);
    $gateway->refunds[$ref] = $gateway->refundState = 'success';
    $event = ['type' => 'REFUND_STATUS_WEBHOOK', 'data' => ['refund' => ['refund_id' => $ref, 'refund_status' => 'SUCCESS', 'refund_amount' => 149]]];
    same([200, 200], [webhook($event)['status'], webhook($event, null, time() - 7)['status']]);
    $row = orderRow($order['order_number']);
    same(['refunded', '199.00', 0, []], [$row['payment_status'], $row['refunded_total'], PaymentService::refundable($order['id']), $shopper->send('GET', '/account/library')['data']], 'a full refund ends access');
    same(['refunded', 2], [Db::value('SELECT status FROM payments WHERE order_id = ?', [$order['id']]), Db::value("SELECT COUNT(*) FROM email_outbox WHERE to_email = ? AND subject LIKE 'Refund%'", [$shopper->email])]);
});

test('refunds: failure, silence, cash orders', static function () use ($gateway): void {
    $shopper = new Shopper();
    $order = $shopper->paidOrder($gateway, [makeProduct() => 1]);
    $gateway->refundState = 'failed';
    PaymentService::refund($order['id'], 12900, 'First try', 'gateway', null);
    same(['paid', 12900], [orderRow($order['order_number'])['payment_status'], PaymentService::refundable($order['id'])]);
    $gateway->refundState = 'success';
    $gateway->down = true;
    $id = PaymentService::refund($order['id'], 12900, 'Second try', 'gateway', null);
    same(['pending', 0], [Db::value('SELECT status FROM refunds WHERE id = ?', [$id]), PaymentService::refundable($order['id'])], 'an unanswered refund still counts');
    $gateway->down = false;
    same('refunded', PaymentService::syncPayment(Db::value('SELECT payment_id FROM refunds WHERE id = ?', [$id])), 'sync finishes it');

    $cash = $shopper->order([makeProduct() => 1], 'cod');
    throws('validation_failed', static fn () => PaymentService::refund($cash['id'], 100, 'Not paid yet', 'manual', null));
    foreach (['processing', 'packed', 'shipped', 'out_for_delivery', 'delivered'] as $status) {
        OrderService::transition($cash['id'], $status, null, null, notify: false);
    }
    throws('conflict', static fn () => PaymentService::refund($cash['id'], 100, 'Cash', 'gateway', null));
    PaymentService::refund($cash['id'], 100, 'Cash', 'manual', null);
    same(['partially_refunded', '1.00'], [orderRow($cash['order_number'])['payment_status'], orderRow($cash['order_number'])['refunded_total']]);
});

test('a second payment for the same order is reported and can be returned', static function () use ($gateway, $notices): void {
    $shopper = new Shopper();
    $order = $shopper->order([makeProduct() => 1]);
    $extra = Db::insert('payments', ['order_id' => $order['id'], 'gateway' => 'cashfree', 'gateway_order_id' => "{$order['order_number']}-9", 'payment_session_id' => 's', 'amount' => '129.00', 'status' => 'pending']);
    $gateway->pay("{$order['order_number']}-1", 129);
    $shopper->send('POST', "/orders/{$order['order_number']}/verify-payment");
    $gateway->pay("{$order['order_number']}-9", 129);
    same('success', PaymentService::syncPayment($extra));
    same([25800, 2], [PaymentService::refundable($order['id']), $notices($order)]);
    PaymentService::refund($order['id'], 12900, 'Paid twice', 'gateway', null);
    same(['paid', '0.00', 12900], [orderRow($order['order_number'])['payment_status'], orderRow($order['order_number'])['refunded_total'], PaymentService::refundable($order['id'])]);
});

test('simulator: local only, and online payment is off without a gateway', static function (): void {
    $shopper = new Shopper();
    $order = $shopper->order([makeProduct() => 1]);
    $path = "/orders/{$order['order_number']}/simulate-payment";
    same(404, $shopper->send('POST', $path, ['outcome' => 'success'])['status'], 'Cashfree is configured');
    Config::override(['cashfree.app_id' => '', 'cashfree.secret_key' => '']);
    same('simulator', $shopper->send('POST', "/orders/{$order['order_number']}/pay")['data']['gateway']);
    same(404, (new Shopper())->send('POST', $path, ['outcome' => 'success'])['status']);
    same('failed', $shopper->send('POST', $path, ['outcome' => 'failed'])['data']['status']);
    same(['status' => 'paid', 'order_status' => 'placed'], $shopper->send('POST', $path, ['outcome' => 'success'])['data']);
    same('paid', $shopper->send('POST', $path, ['outcome' => 'success'])['data']['status']);

    $shopper->fill([makeProduct() => 1]);
    Config::override(['app.env' => 'production']);
    same(404, $shopper->send('POST', $path, ['outcome' => 'success'])['status']);
    same(404, webhook(paymentEvent('X', 1))['status']);
    $option = $shopper->send('POST', '/checkout/quote', ['address_id' => $shopper->address])['data']['payment_options'][0];
    same([false, true], [$option['available'], str_contains($option['reason'], 'not available')]);
    same(['payment_method'], array_keys($shopper->checkout()['error']['fields']));
    same(false, Settings::site()['online_payment_enabled']);
    Config::override(['app.env' => 'local']);
});
