<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Orders\ReturnService;
use Gimt\Store\Payments\PaymentService;

require_once __DIR__ . '/integrations_fixtures.php';
require_once __DIR__ . '/commerce_support.php';

/** Keys that change while payments are open, a Cashfree that does not answer, refunds made elsewhere, test payments. */

const LIVE = ['app_id' => 'LIVEAPP', 'secret_key' => 'cfsk_ma_prod_secret_live_0001', 'mode' => 'production', 'methods' => ['upi'], 'is_active' => true];
const TRIAL = ['app_id' => 'TESTAPP', 'secret_key' => 'cfsk_ma_test_secret_test_0002', 'mode' => 'sandbox', 'methods' => ['upi'], 'is_active' => true];

$file = Config::storage('cashfree-accounts.json');
$state = static fn (): array => json_decode(file_get_contents($file), true);
$change = static function (callable $edit) use ($file, $state): void {
    $now = $state();
    $edit($now);
    file_put_contents($file, json_encode($now));
};
file_put_contents($file, json_encode(['secrets' => ['LIVEAPP' => LIVE['secret_key'], 'TESTAPP' => TRIAL['secret_key']], 'orders' => [], 'refunds' => [], 'calls' => []]));
$port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/commerce_accounts_stub.php'], ['STUB_STATE' => $file]);
$owner = signIn('super_admin');

$save = static fn (array $keys): int => $owner->send('PUT', '/admin/settings/payments', $keys)['status'];
$cashfree = static function () use ($port): void {
    shop();
    PaymentService::useGateway(null);
    Config::override(['cashfree.app_id' => '', 'cashfree.secret_key' => '', 'cashfree.api' => "http://127.0.0.1:$port", 'cashfree.api_version' => '2026-01-01']);
};
$pay = static fn (string $account, string $id) => $change(static function (array &$s) use ($account, $id): void {
    $s['orders'][$account][$id]['status'] = 'PAID';
});
$hook = static function (array $event, string $secret): int {
    $time = (string) (time() * 1000);
    $signature = base64_encode(hash_hmac('sha256', $time . json_encode($event), $secret, true));
    return (new Browser())->send('POST', '/webhooks/cashfree', $event, ['x-webhook-timestamp' => $time, 'x-webhook-signature' => $signature, 'x-gimt-client' => ''])['status'];
};
$runOut = static function (array $order): void {
    Db::exec('UPDATE orders SET expires_at = NOW() - INTERVAL 1 SECOND WHERE id = ?', [$order['id']]);
    OrderService::expireUnpaid();
};
$later = static function (): void {
    Db::exec('UPDATE payments SET ask_at = NOW() WHERE ask_at IS NOT NULL');
    OrderService::expireUnpaid();
};
$titles = static fn (): array => Db::column("SELECT title FROM notifications WHERE title NOT LIKE 'New order%' ORDER BY id");
$paymentOf = static fn (array $order): array => Db::one('SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1', [$order['id']]);

test('a payment made before the keys were changed still arrives, by webhook, return page or cron', static function () use ($cashfree, $save, $pay, $hook, $runOut): void {
    $cashfree();
    foreach (['webhook', 'return page', 'cron'] as $way) {
        same(200, $save(LIVE));
        $shopper = new Shopper();
        $order = $shopper->order([makeProduct() => 1]);
        $id = "{$order['order_number']}-1";
        $pay('LIVEAPP', $id);
        same(200, $save(TRIAL));
        match ($way) {
            'webhook' => same([401, 200], [$hook(paymentEvent($id, 129), TRIAL['secret_key']), $hook(paymentEvent($id, 129), LIVE['secret_key'])]),
            'return page' => same('paid', $shopper->send('POST', "/orders/{$order['order_number']}/verify-payment")['data']['status']),
            'cron' => $runOut($order),
        };
        $row = orderRow($order['order_number']);
        same(['placed', 'paid', 0], [$row['status'], $row['payment_status'], $row['is_test']], $way);
        check(str_starts_with($row['invoice_number'], 'GS/'), $row['invoice_number']);
    }
});

test('after a change of keys nobody pays twice, and a new try uses the new account', static function () use ($cashfree, $save, $pay, $paymentOf): void {
    $cashfree();
    $save(LIVE);
    $shopper = new Shopper();
    $order = $shopper->order([makeProduct() => 1]);
    $number = $order['order_number'];
    $save(TRIAL);
    $start = $shopper->send('POST', "/orders/$number/pay")['data'];
    same(['sandbox', "session-TESTAPP-$number-2"], [$start['mode'], $start['payment_session_id']]);
    same('sandbox:TESTAPP', $paymentOf($order)['account']);
    $pay('LIVEAPP', "$number-1");
    same(409, $shopper->send('POST', "/orders/$number/pay")['status'], 'the first one was paid meanwhile');
    same('paid', orderRow($number)['payment_status']);
    $pay('TESTAPP', "$number-2");
    same('success', PaymentService::syncPayment($paymentOf($order)['id']));
    same(25800, PaymentService::refundable($order['id']));
});

test('a refund that is under way stays with the account it was started at', static function () use ($cashfree, $save, $pay, $state, $change, $titles, $owner): void {
    $cashfree();
    $save(LIVE);
    $buy = static function () use ($pay): array {
        $shopper = new Shopper();
        $order = $shopper->order([makeProduct() => 1]);
        $pay('LIVEAPP', "{$order['order_number']}-1");
        same('paid', $shopper->send('POST', "/orders/{$order['order_number']}/verify-payment")['data']['status']);
        return $order;
    };
    [$order, $other] = [$buy(), $buy()];
    $refund = PaymentService::refund($order['id'], 100_00, 'Damaged', 'gateway', null);
    $save(TRIAL);
    $old = static fn () => Db::exec('UPDATE refunds SET created_at = NOW() - INTERVAL 11 MINUTE');
    $old();
    PaymentService::syncPendingRefunds();
    same(['pending', [], []], [Db::value('SELECT status FROM refunds WHERE id = ?', [$refund]), $titles(), array_keys($state()['refunds']['TESTAPP'] ?? [])]);
    $change(static function (array &$s) use ($order): void {
        $s['refunds']['LIVEAPP']["{$order['order_number']}R1"]['refund_status'] = 'SUCCESS';
    });
    PaymentService::syncPendingRefunds();
    same('success', Db::value('SELECT status FROM refunds WHERE id = ?', [$refund]));

    PaymentService::refund($order['id'], 29_00, 'Rest', 'gateway', null);
    same(200, $owner->send('DELETE', '/admin/settings/payments')['status']);
    $save(TRIAL);
    $old();
    PaymentService::syncPendingRefunds();
    PaymentService::syncPendingRefunds();
    same(["The refund for {$order['order_number']} cannot be checked"], $titles(), 'the keys were removed: staff look it up');
    $refused = throws('conflict', static fn () => PaymentService::refund($other['id'], 1_00, 'Damaged', 'gateway', null));
    check(str_contains($refused->getMessage(), 'made with other Cashfree keys'), $refused->getMessage());
});

test('no key of any account is written down, and a new secret replaces the old one', static function () use ($cashfree, $save, $hook, $owner): void {
    $cashfree();
    $save(LIVE);
    $save(TRIAL);
    $answer = $owner->send('GET', '/admin/settings/payments')['response']->content();
    $written = writtenDown();
    foreach ([LIVE, TRIAL] as $keys) {
        check(!str_contains($answer, $keys['secret_key']) && !str_contains($written, $keys['secret_key']), 'a secret is readable');
    }
    $new = 'cfsk_ma_test_secret_new_0003';
    $save(['secret_key' => $new] + TRIAL);
    $event = ['type' => 'PAYMENT_CHARGES_WEBHOOK', 'data' => []];
    same([401, 200], [$hook($event, TRIAL['secret_key']), $hook($event, $new)]);
});

test('an order that ran out while Cashfree could not be asked is asked about again', static function () use ($cashfree, $save, $change, $pay, $runOut, $later, $titles, $paymentOf, $port, $owner): void {
    $cashfree();
    $save(LIVE);
    $orders = array_map(static fn (): array => (new Shopper())->order([makeProduct() => 1]), range(1, 3));
    [$paid, $unpaid, $lost] = $orders;
    $pay('LIVEAPP', "{$paid['order_number']}-1");
    $change(static fn (array &$s) => $s['secrets']['LIVEAPP'] = 'another one'); // a new secret was made at Cashfree
    array_map($runOut, $orders);
    same(['cancelled', 'cancelled'], [orderRow($paid['order_number'])['status'], orderRow($unpaid['order_number'])['status']]);
    same(['Cashfree refuses the saved keys'], $titles(), 'told once');
    $check = $owner->send('GET', '/admin/settings/payments')['data']['connection']['check'];
    check(!$check['ok'] && str_contains($check['message'], 'refuses these keys in live mode'), json_encode($check));

    $change(static fn (array &$s) => $s['secrets']['LIVEAPP'] = LIVE['secret_key']);
    $later();
    $row = orderRow($paid['order_number']);
    same(['placed', 'paid', null], [$row['status'], $row['payment_status'], $paymentOf($paid)['ask_at']]);
    same(true, $owner->send('GET', '/admin/settings/payments')['data']['connection']['check']['ok']);
    check($paymentOf($unpaid)['ask_at'] > date('Y-m-d H:i:s'), 'still open at Cashfree, so it is asked about again');
    $change(static fn (array &$s) => $s['orders']['LIVEAPP']["{$unpaid['order_number']}-1"]['status'] = 'EXPIRED');
    $later();
    same([null, 'cancelled'], [$paymentOf($unpaid)['ask_at'], orderRow($unpaid['order_number'])['status']]);

    Config::override(['cashfree.api' => 'http://127.0.0.1:9']);
    Db::exec('UPDATE payments SET created_at = NOW() - INTERVAL 4 DAY WHERE order_id = ?', [$lost['id']]);
    $later();
    $later();
    same([null, ["Check the payment of {$lost['order_number']}"]], [$paymentOf($lost)['ask_at'], array_slice($titles(), 1)], 'after some days staff look it up, once');
});

test('a payment after the customer cancelled is found without a webhook', static function () use ($cashfree, $save, $pay, $later, $titles): void {
    $cashfree();
    $save(LIVE);
    $shopper = new Shopper();
    $order = $shopper->order([makeProduct() => 1]);
    same(200, $shopper->send('POST', "/account/orders/{$order['order_number']}/cancel", ['reason' => 'Mistake'])['status']);
    $pay('LIVEAPP', "{$order['order_number']}-1");
    $later();
    $row = orderRow($order['order_number']);
    same(['cancelled', 'paid', 129_00, ["Refund needed for {$order['order_number']}"]], [$row['status'], $row['payment_status'], PaymentService::refundable($order['id']), $titles()]);
});

test('payments in test mode are no sales', static function () use ($cashfree, $save, $pay, $owner): void {
    $cashfree();
    $save(TRIAL);
    $before = $owner->send('GET', '/admin/reports/sales')['data']['summary'];
    $counter = Db::value("SELECT value FROM counters WHERE name LIKE 'invoice%'");
    $shopper = new Shopper();
    $order = $shopper->order([makeProduct() => 1]);
    $pay('TESTAPP', "{$order['order_number']}-1");
    $shopper->send('POST', "/orders/{$order['order_number']}/verify-payment");
    $row = orderRow($order['order_number']);
    same(['placed', 1, "TEST-{$order['order_number']}"], [$row['status'], $row['is_test'], $row['invoice_number']]);
    same($counter, Db::value("SELECT value FROM counters WHERE name LIKE 'invoice%'"), 'no invoice number is used up');
    same($before, $owner->send('GET', '/admin/reports/sales')['data']['summary']);
    same([true, true], [$owner->send('GET', '/admin/orders')['data'][0]['is_test'], $owner->send('GET', '/admin/payments')['data'][0]['is_test']]);
    check(str_contains(Db::value("SELECT body FROM notifications WHERE title LIKE 'New order%'"), 'Paid in test mode'), 'notice');
});

test('a refund made in the Cashfree dashboard is recorded once', static function () use ($titles): void {
    $gateway = shop();
    Db::exec('DELETE FROM integrations');
    Gimt\Support\Integrations::flush();
    $shopper = new Shopper();
    [$ebook] = makeEbook();
    $order = $shopper->paidOrder($gateway, [$ebook => 1]);
    $event = static fn (string $ref, float $amount): array => ['type' => 'REFUND_STATUS_WEBHOOK', 'data' => ['refund' => ['refund_id' => $ref, 'order_id' => "{$order['order_number']}-1", 'refund_status' => 'SUCCESS', 'refund_amount' => $amount]]];
    same(503, webhook($event('dash1', 199))['status'], 'Cashfree itself has to confirm it');
    $gateway->refunds = ['dash1' => 'success', 'dash2' => 'success', 'dash3' => 'failed'];
    same([200, 200], [webhook($event('dash1', 199))['status'], webhook($event('dash1', 199), null, time() - 5)['status']]);
    $row = orderRow($order['order_number']);
    same(['refunded', '199.00', 0, 0], [$row['payment_status'], $row['refunded_total'], PaymentService::refundable($order['id']), count($shopper->send('GET', '/account/library')['data'])]);
    same([200, 200], [webhook($event('dash2', 50))['status'], webhook($event('dash3', 50))['status']]);
    same([1, array_fill(0, 2, "Refund made at Cashfree: {$order['order_number']}")], [Db::value('SELECT COUNT(*) FROM refunds WHERE order_id = ?', [$order['id']]), $titles()], 'more than was paid: staff compare');
});

test('a return is complete when its money has arrived, not before', static function (): void {
    $gateway = shop();
    $shopper = new Shopper();
    $order = $shopper->paidOrder($gateway, [makeProduct() => 1]);
    foreach (['processing', 'packed', 'shipped', 'out_for_delivery', 'delivered'] as $status) {
        OrderService::transition($order['id'], $status, null, null, notify: false);
    }
    $item = Db::value('SELECT id FROM order_items WHERE order_id = ?', [$order['id']]);
    $return = $shopper->send('POST', "/account/orders/{$order['order_number']}/returns", ['order_item_id' => $item, 'qty' => 1, 'reason' => 'Damaged'])['data']['id'];
    ReturnService::update($return, 'approved', null, false, null);
    ReturnService::update($return, 'received', null, false, null);
    $now = static fn (): array => [Db::value('SELECT status FROM return_requests WHERE id = ?', [$return]), Db::value("SELECT COUNT(*) FROM order_events WHERE order_id = ? AND status = 'return_refunded'", [$order['id']])];
    $settle = static function (string $result) use ($gateway, $order): void {
        $ref = Db::value('SELECT refund_ref FROM refunds WHERE order_id = ? ORDER BY id DESC LIMIT 1', [$order['id']]);
        $gateway->refunds[$ref] = $result;
        same(200, webhook(['type' => 'REFUND_STATUS_WEBHOOK', 'data' => ['refund' => ['refund_id' => $ref, 'try' => $result]]])['status']);
    };
    $gateway->refundState = 'pending';
    ReturnService::refund($return, $order['id'], 80_00, 'Return', 'gateway', null);
    same(['received', 0], $now());
    throws('conflict', static fn () => ReturnService::refund($return, $order['id'], 40_00, 'Return', 'gateway', null));
    check(str_contains(throws('conflict', static fn () => ReturnService::update($return, 'refunded', null, false, null))->getMessage(), 'still on its way'), 'by hand');
    $settle('failed');
    same(['received', 0], $now());
    ReturnService::refund($return, $order['id'], 80_00, 'Return', 'gateway', null);
    $settle('success');
    same(['refunded', 1], $now());
});

test('the warning about a wrong signature goes when a right one arrives', static function () use ($cashfree, $save, $hook, $owner): void {
    $cashfree();
    $save(LIVE);
    $event = ['type' => 'PAYMENT_CHARGES_WEBHOOK', 'data' => []];
    $warned = static fn (): bool => $owner->send('GET', '/admin/settings/payments')['data']['webhook']['refused_at'] !== null;
    $hook($event, LIVE['secret_key']);
    same(401, (new Browser())->send('POST', '/webhooks/cashfree', ['x' => 1], ['x-gimt-client' => ''])['status']);
    same(false, $warned(), 'a stranger without a signature says nothing about the keys');
    $hook($event, 'wrong');
    same(true, $warned());
    $hook(['data' => ['n' => 2]] + $event, LIVE['secret_key']);
    same(false, $warned());
});
