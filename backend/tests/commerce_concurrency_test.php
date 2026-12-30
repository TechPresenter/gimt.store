<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Payments\PaymentService;

require_once __DIR__ . '/commerce_support.php';

/**
 * Runs jobs at the same moment, each in its own PHP process.
 *
 * @param list<array> $jobs for commerce_worker.php
 * @return list<array>
 */
function parallel(array $jobs): array
{
    $at = microtime(true) + 1.2;
    $running = [];
    foreach ($jobs as $job) {
        $process = proc_open([PHP_BINARY, __DIR__ . '/commerce_worker.php', base64_encode(json_encode(['at' => $at] + $job))], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        $running[] = [$process, $pipes];
    }
    return array_map(static function (array $entry): array {
        [$process, $pipes] = $entry;
        [$output, $errors] = [stream_get_contents($pipes[1]), stream_get_contents($pipes[2])];
        proc_close($process);
        return json_decode($output, true) ?? throw new RuntimeException("worker failed: $output $errors");
    }, $running);
}

/** The job that sends one shopper's checkout. */
function checkoutJob(Shopper $shopper, float $total, string $payment = 'cod', ?string $key = null): array
{
    return ['cookies' => $shopper->browser->cookies, 'request' => ['POST', '/checkout', [
        'address_id' => $shopper->address, 'payment_method' => $payment, 'expected_total' => $total, 'idempotency_key' => $key ?? bin2hex(random_bytes(16)),
    ]]];
}

$gateway = shop(['cod_fee' => 0]);

test('the last unit is sold once', static function (): void {
    for ($round = 0; $round < 3; $round++) {
        $book = makeProduct(['stock_qty' => 1]);
        $jobs = [];
        for ($i = 0; $i < 4; $i++) {
            $shopper = new Shopper();
            $shopper->fill([$book => 1]);
            $jobs[] = checkoutJob($shopper, 129);
        }
        $results = parallel($jobs);
        $statuses = array_column($results, 'status');
        sort($statuses);
        same([200, 409, 409, 409], $statuses, json_encode($results));
        same([0, 1, 1], [stockOf($book), Db::value('SELECT COUNT(*) FROM order_items WHERE product_id = ?', [$book]), Db::value("SELECT COUNT(*) FROM stock_movements WHERE product_id = ? AND type = 'sale'", [$book])]);
    }
});

test('the same key at the same time gives one order', static function (): void {
    $shopper = new Shopper();
    $book = makeProduct(['stock_qty' => 9]);
    $shopper->fill([$book => 2]);
    $results = parallel(array_fill(0, 3, checkoutJob($shopper, 209, 'cod', 'same-key-0123456789')));
    same([200, 200, 200], array_column($results, 'status'), json_encode($results));
    same([1, 1, 7], [count(array_unique(array_column(array_column($results, 'data'), 'order_number'))), Db::value('SELECT COUNT(*) FROM orders WHERE user_id = ?', [$shopper->id]), stockOf($book)]);
});

test('two carts in opposite order do not deadlock', static function (): void {
    [$a, $b] = [makeProduct(['stock_qty' => 50]), makeProduct(['stock_qty' => 50])];
    $jobs = [];
    for ($i = 0; $i < 4; $i++) {
        $shopper = new Shopper();
        $shopper->fill($i % 2 ? [$a => 1, $b => 1] : [$b => 1, $a => 1]);
        $jobs[] = checkoutJob($shopper, 209);
    }
    same([200, 200, 200, 200], array_column(parallel($jobs), 'status'));
    same([46, 46], [stockOf($a), stockOf($b)]);
});

test('a coupon for one customer is used once, paid or not', static function (): void {
    foreach (['cod', 'cashfree'] as $payment) {
        $code = "LIMIT-$payment";
        makeCoupon($code, ['type' => 'fixed', 'value' => 20, 'usage_limit' => 1]);
        $jobs = [];
        for ($i = 0; $i < 3; $i++) {
            $shopper = new Shopper();
            $shopper->fill([makeProduct(['price' => '100.00']) => 1], $code);
            $jobs[] = checkoutJob($shopper, 129, $payment);
        }
        $results = parallel($jobs);
        $statuses = array_column($results, 'status');
        sort($statuses);
        same([200, 409, 409], $statuses, json_encode($results));
        same(1, Db::value('SELECT COUNT(*) FROM orders WHERE coupon_code = ?', [$code]));
    }
});

test('payment, cancellation and expiry at the same moment', static function () use ($gateway): void {
    $shopper = new Shopper();
    [$ebook] = makeEbook();
    $book = makeProduct(['stock_qty' => 5]);
    $order = $shopper->order([$ebook => 1, $book => 1]);
    $payment = Db::value('SELECT id FROM payments WHERE order_id = ?', [$order['id']]);
    $pay = ['call' => [OrderService::class, 'markPaid'], 'arguments' => [$order['id'], $payment, ['amount' => (int) round($order['grand_total'] * 100), 'currency' => 'INR']]];
    $results = array_column(parallel([$pay, $pay, $pay]), 'result');
    sort($results);
    same([false, false, true], $results);
    same([1, 1, 4], [Db::value('SELECT COUNT(*) FROM digital_entitlements WHERE order_id = ?', [$order['id']]), Db::value('SELECT sold_count FROM products WHERE id = ?', [$book]), stockOf($book)]);

    $second = $shopper->order([$book => 2]);
    $cancel = ['call' => [OrderService::class, 'cancel'], 'arguments' => [$second['id'], 'Twice', $shopper->id]];
    $pay['arguments'] = [$second['id'], Db::value('SELECT id FROM payments WHERE order_id = ?', [$second['id']]), ['amount' => (int) round($second['grand_total'] * 100), 'currency' => 'INR']];
    parallel([$cancel, $pay, $cancel]);
    $row = orderRow($second['order_number']);
    same(['cancelled', 'paid', 4], [$row['status'], $row['payment_status'], stockOf($book)], 'cancelled and paid: to be refunded, stock back once');
    same((int) round($second['grand_total'] * 100), PaymentService::refundable($second['id']));

    $refund = ['call' => [PaymentService::class, 'refund'], 'arguments' => [$second['id'], (int) round($second['grand_total'] * 100), 'Cancelled', 'manual', null]];
    $results = parallel([$refund, $refund]);
    same([1, 1], [count(array_column($results, 'result')), count(array_column($results, 'error'))], json_encode($results));
});

test('one download link opened twice at once counts once', static function () use ($gateway): void {
    $shopper = new Shopper();
    [$ebook, $file] = makeEbook();
    $shopper->paidOrder($gateway, [$ebook => 1]);
    $entitlement = $shopper->send('GET', '/account/library')['data'][0]['entitlement_id'];
    $url = substr($shopper->send('POST', "/account/library/$entitlement/files/$file/link")['data']['url'], strlen('/api/v1'));
    $statuses = array_column(parallel(array_fill(0, 3, ['cookies' => $shopper->browser->cookies, 'request' => ['GET', $url]])), 'status');
    sort($statuses);
    same([200, 404, 404], $statuses);
    same(1, Db::value('SELECT download_count FROM digital_entitlements WHERE id = ?', [$entitlement]));
});
