<?php
declare(strict_types=1);

/**
 * A tiny Snapkio for "php -S": writes down every request and answers with the documented shapes.
 * What a message meets depends on the last digit of the number, or on STUB_ANSWER in the answer file.
 */
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$headers = array_change_key_case(getallheaders());
$body = json_decode((string) file_get_contents('php://input'), true);
file_put_contents(getenv('STUB_LOG'), json_encode(['method' => $_SERVER['REQUEST_METHOD'], 'path' => $path, 'query' => $_GET, 'headers' => $headers, 'body' => $body]) . "\n", FILE_APPEND);

$error = static fn (int $status, string $code, array|object $details = new stdClass(), string $message = 'Explained by Snapkio', array $extra = []): array
    => [$status, ['error' => ['code' => $code, 'message' => $message, 'details' => $details, 'requestId' => 'req_1']], $extra];
$key = substr($headers['authorization'] ?? '', 7);
$mode = trim((string) @file_get_contents(getenv('STUB_LOG') . '.mode'));
$answer = match (true) {
    $mode === 'slow' => (static function (): array { sleep(3); return [200, [], []]; })(),
    !str_starts_with($key, 'sk_') || str_contains($key, 'wrong') => $error(401, 'UNAUTHENTICATED'),
    $path === '/whatsapp/templates' && ($_GET['cursor'] ?? '') === 'next' => [200, ['items' => [['id' => 't3', 'name' => 'order_shipped', 'language' => 'en', 'status' => 'APPROVED', 'category' => 'UTILITY', 'components' => [['type' => 'BODY', 'text' => 'Hello {{1}}, order {{2}}']]]], 'nextCursor' => null], []],
    $path === '/whatsapp/templates' => [200, ['items' => [['name' => 'order_shipped', 'language' => 'hi'], ['id' => 'without a name']], 'nextCursor' => (int) ($_GET['limit'] ?? 50) === 1 ? null : 'next'], []],
    $path === '/contacts' => str_contains($key, 'nocontacts') ? $error(403, 'FORBIDDEN', ['missing' => ['contacts.create']]) : [201, ['id' => 'c1'], []],
    $path !== '/whatsapp/messages' => $error(404, 'NOT_FOUND'),
    str_starts_with($key, 'sk_test_') => $error(403, 'FORBIDDEN', ['reason' => 'sandbox_read_only']),
    $mode === 'balance' => $error(402, 'INSUFFICIENT_BALANCE'),
    $mode === 'busy' => $error(429, 'RATE_LIMITED', ['reason' => 'rate_limit', 'retryAfterSec' => 90], extra: ['Retry-After: 120']),
    $mode === 'broken' => $error(502, 'UPSTREAM_UNAVAILABLE'),
    $mode === 'refuse' => $error(422, 'VALIDATION_FAILED', [['path' => 'params.body', 'message' => 'Expected 3 values, key sk_live_secret', 'code' => 'custom']], 'Not valid'),
    default => [201, ['id' => 'msg_' . substr($body['to'], -4), 'contactId' => 'c1', 'direction' => 'outbound', 'type' => 'template', 'status' => 'queued', 'wamid' => null, 'createdAt' => '2026-12-27T10:00:00.000Z'], []],
};
[$status, $json, $extra] = $answer;
http_response_code($status);
header('Content-Type: application/json');
foreach ($extra as $line) {
    header($line);
}
echo json_encode($json);
