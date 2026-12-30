<?php
declare(strict_types=1);

/** A Cashfree with several accounts for "php -S": each one (x-client-id) knows only its own orders and refunds. Everything is in the file STUB_STATE. */
$file = getenv('STUB_STATE');
$state = json_decode(file_get_contents($file), true);
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'];
$body = json_decode((string) file_get_contents('php://input'), true) ?? [];
$headers = array_change_key_case(getallheaders());
$account = $headers['x-client-id'];
$answer = [404, ['code' => 'not_found', 'message' => 'nothing here']];
if (($state['secrets'][$account] ?? null) !== $headers['x-client-secret']) {
    $answer = [401, ['code' => 'request_failed', 'message' => 'authentication Failed']];
} elseif ($method === 'POST' && $path === '/orders') {
    $state['orders'][$account][$body['order_id']] = ['status' => 'ACTIVE', 'amount' => $body['order_amount']];
    $answer = [200, ['payment_session_id' => "session-$account-{$body['order_id']}", 'order_status' => 'ACTIVE']];
} elseif (preg_match('#^/orders/([^/]+)(?:/(payments|refunds)(?:/([^/]+))?)?$#', $path, $m) && isset($state['orders'][$account][$m[1]])) {
    ['status' => $status, 'amount' => $amount] = $state['orders'][$account][$m[1]];
    $payment = ['cf_payment_id' => 5, 'payment_status' => 'SUCCESS', 'payment_amount' => $amount, 'payment_currency' => 'INR', 'payment_group' => 'upi', 'payment_time' => '2026-12-27T10:00:00+05:30'];
    $refund = $m[3] ?? $body['refund_id'] ?? '';
    if ($method === 'POST') {
        $state['refunds'][$account][$refund] = ['cf_refund_id' => "cf-$refund", 'refund_status' => 'PENDING', 'refund_amount' => $body['refund_amount']];
    }
    $answer = match (true) {
        !isset($m[2]) => [200, ['order_status' => $status]],
        $m[2] === 'payments' => [200, $status === 'PAID' ? [$payment] : []],
        isset($state['refunds'][$account][$refund]) => [200, $state['refunds'][$account][$refund]],
        default => $answer,
    };
}
$state['calls'][] = "$account $method $path $answer[0]";
file_put_contents($file, json_encode($state));
http_response_code($answer[0]);
header('Content-Type: application/json');
echo json_encode($answer[1]);
