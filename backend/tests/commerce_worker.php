<?php
declare(strict_types=1);

/**
 * One of several processes started by parallel() in commerce_concurrency_test.php. Reads {at, request|call} from
 * argv[1], waits for the common start time and prints the result as JSON.
 */
require dirname(__DIR__) . '/src/bootstrap.php';
require __DIR__ . '/support.php';

$job = json_decode(base64_decode($argv[1]), true, flags: JSON_THROW_ON_ERROR);
Gimt\Core\Db::value('SELECT 1');
time_sleep_until(max(microtime(true) + 0.001, $job['at']));

if (isset($job['call'])) {
    try {
        $result = ['result' => $job['call'](...$job['arguments'])];
    } catch (Gimt\Core\ApiException $e) {
        $result = ['error' => $e->errorCode];
    }
} else {
    $browser = new Browser();
    $browser->cookies = $job['cookies'];
    $reply = $browser->send(...$job['request']);
    $result = ['status' => $reply['status'], 'data' => $reply['data'], 'error' => $reply['error']['code'] ?? null];
}
echo json_encode($result, JSON_THROW_ON_ERROR);
