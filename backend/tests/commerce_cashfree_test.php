<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Store\Payments\CashfreeGateway;
use Gimt\Store\Payments\GatewayException;

$log = Config::storage('cashfree-stub.log');
$socket = stream_socket_server('tcp://127.0.0.1:0');
$port = (int) substr(strrchr(stream_socket_get_name($socket, false), ':'), 1);
fclose($socket);
$server = proc_open([PHP_BINARY, '-S', "127.0.0.1:$port", __DIR__ . '/commerce_cashfree_stub.php'], [1 => ['file', "$log.out", 'w'], 2 => ['file', "$log.out", 'a']], $pipes, null, ['STUB_LOG' => $log] + getenv());
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $port, $code, $text, 0.1); $i++) {
    usleep(100_000);
}
Config::override(['cashfree.app_id' => 'app-1', 'cashfree.secret_key' => 'secret-1', 'cashfree.api_version' => '2026-01-01', 'cashfree.mode' => 'sandbox', 'app.url' => 'https://gimt.store']);
$cashfree = new CashfreeGateway("http://127.0.0.1:$port");
$order = ['id' => 'GIMT1001-1', 'amount' => 129950, 'currency' => 'INR', 'order_number' => 'GIMT1001', 'expires_at' => '2026-12-27T11:00:00+05:30', 'customer_id' => 'customer7', 'name' => 'Asha', 'email' => 'asha@example.com', 'phone' => '9876543210'];
$refused = static function (callable $call): bool {
    try {
        $call();
    } catch (GatewayException $e) {
        check(!str_contains($e->getMessage(), 'secret-1'), 'the secret is in the message');
        return $e->unreachable;
    }
    throw new RuntimeException('nothing was thrown');
};

test('Cashfree: create order sends the documented request, repeatably', static function () use ($cashfree, $order, $log): void {
    same(['session_GIMT1001-1', 'session_GIMT1001-1'], [$cashfree->createOrder($order), $cashfree->createOrder($order)]);
    [$first, $second] = array_map(static fn (string $line): array => json_decode($line, true), file($log));
    same([
        'order_id' => 'GIMT1001-1', 'order_amount' => 1299.5, 'order_currency' => 'INR',
        'customer_details' => ['customer_id' => 'customer7', 'customer_name' => 'Asha', 'customer_email' => 'asha@example.com', 'customer_phone' => '9876543210'],
        'order_meta' => ['return_url' => 'https://gimt.store/checkout/result?order=GIMT1001', 'notify_url' => 'https://gimt.store/api/v1/webhooks/cashfree'],
        'order_expiry_time' => '2026-12-27T11:00:00+05:30', 'order_note' => 'Order GIMT1001',
    ], $first['body']);
    same(['app-1', 'secret-1', '2026-01-01'], [$first['headers']['x-client-id'], $first['headers']['x-client-secret'], $first['headers']['x-api-version']]);
    check(preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/', $first['headers']['x-idempotency-key']) === 1, 'not a UUID');
    same($first['headers']['x-idempotency-key'], $second['headers']['x-idempotency-key']);
});

test('Cashfree: payment states', static function () use ($cashfree): void {
    $paid = $cashfree->status('PAID-1');
    same(['paid', '2', 129950, 'INR', 'upi'], [$paid['state'], $paid['payment']['payment_id'], $paid['payment']['amount'], $paid['payment']['currency'], $paid['payment']['method']]);
    same(['failed', 'pending', 'open', 'closed', 'pending'], array_map(static fn (string $id): string => $cashfree->status($id)['state'], ['FAILED-1', 'WAITING-1', 'OPEN-1', 'OVER-1', 'LISTED-LATER-1']));
});

test('Cashfree: refunds and errors', static function () use ($cashfree, $order, $refused, $port): void {
    same(['id' => '77', 'status' => 'pending'], $cashfree->refund('PAID-1', 'R1', 5000, 'ok'));
    same([['id' => '77', 'status' => 'success'], null], [$cashfree->refundStatus('PAID-1', 'R1'), $cashfree->refundStatus('PAID-1', 'R2')]);
    same([false, true, true], [
        $refused(static fn () => $cashfree->createOrder(['id' => 'TAKEN-1'] + $order)),
        $refused(static fn () => $cashfree->status('BROKEN-1')),
        $refused(static fn () => (new CashfreeGateway('http://127.0.0.1:' . ($port === 9 ? 10 : 9)))->status('PAID-1')),
    ], 'only outages may be retried');
    $logged = implode('', array_map(file_get_contents(...), glob(Config::storage('logs/app-*.log'))));
    check(str_contains($logged, 'order_already_exists') && !str_contains($logged, 'secret-1'), 'log');
});

test('Cashfree: webhook signature', static function () use ($cashfree): void {
    $good = base64_encode(hash_hmac('sha256', '1766800000000{"a":1}', 'secret-1', true));
    same([true, false, false, false], [
        $cashfree->isSigned('{"a":1}', '1766800000000', $good),
        $cashfree->isSigned('{"a":2}', '1766800000000', $good),
        $cashfree->isSigned('{"a":1}', '1766800000001', $good),
        $cashfree->isSigned('{"a":1}', '1766800000000', ''),
    ]);
});

proc_terminate($server);
proc_close($server);
Config::override(['app.url' => 'http://localhost:3100']);
