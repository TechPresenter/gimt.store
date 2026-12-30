<?php
declare(strict_types=1);

/** A tiny Cashfree for "php -S": writes down every request and answers with the documented response shapes. */
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$body = json_decode((string) file_get_contents('php://input'), true);
$headers = array_change_key_case(getallheaders());
file_put_contents(getenv('STUB_LOG'), json_encode(['method' => $_SERVER['REQUEST_METHOD'], 'path' => $path, 'headers' => $headers, 'body' => $body]) . "\n", FILE_APPEND);

$payment = static fn (string $status, int $id): array => [
    'cf_payment_id' => $id, 'payment_status' => $status, 'payment_amount' => 1299.5, 'payment_currency' => 'INR', 'payment_group' => 'upi',
    'payment_message' => "$status message", 'payment_time' => "2026-12-27T10:0$id:00+05:30", 'payment_method' => ['upi' => ['upi_id' => 'a@b']],
];
if (str_contains($headers['x-client-secret'] ?? '', 'wrong')) {
    http_response_code(401);
    header('Content-Type: application/json');
    exit(json_encode(['code' => 'request_failed', 'message' => 'authentication Failed', 'type' => 'authentication_error']));
}
[$status, $answer] = match ($_SERVER['REQUEST_METHOD'] . ' ' . $path) {
    'POST /orders' => $body['order_id'] === 'TAKEN-1' ? [409, ['code' => 'order_already_exists', 'message' => 'order with same id is already present']] : [200, ['cf_order_id' => '1', 'payment_session_id' => "session_{$body['order_id']}", 'order_status' => 'ACTIVE']],
    'GET /orders/PAID-1' => [200, ['order_status' => 'PAID']],
    'GET /orders/PAID-1/payments' => [200, [$payment('FAILED', 1), $payment('SUCCESS', 2)]],
    'GET /orders/LISTED-LATER-1' => [200, ['order_status' => 'PAID']],
    'GET /orders/FAILED-1', 'GET /orders/WAITING-1', 'GET /orders/OPEN-1' => [200, ['order_status' => 'ACTIVE']],
    'GET /orders/FAILED-1/payments' => [200, [$payment('PENDING', 1), $payment('FAILED', 2)]],
    'GET /orders/WAITING-1/payments' => [200, [$payment('PENDING', 3), $payment('FAILED', 2)]],
    'GET /orders/OPEN-1/payments', 'GET /orders/LISTED-LATER-1/payments', 'GET /orders/OVER-1/payments' => [200, []],
    'GET /orders/OVER-1' => [200, ['order_status' => 'EXPIRED']],
    'POST /orders/PAID-1/refunds' => [200, ['cf_refund_id' => 77, 'refund_status' => 'PENDING']],
    'GET /orders/PAID-1/refunds/R1' => [200, ['cf_refund_id' => '77', 'refund_status' => 'SUCCESS']],
    'GET /orders/BROKEN-1' => [500, ['message' => 'internal error']],
    default => [404, ['code' => 'not_found', 'message' => 'nothing here']],
};
http_response_code($status);
header('Content-Type: application/json');
echo json_encode($answer);
