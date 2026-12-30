<?php
declare(strict_types=1);

/**
 * One of several processes that courier_core_test.php starts at the same moment. Reads {at, log, ends, cookies, path, body}
 * from argv[1], books a parcel with a slow partner and prints the status. "ends": it dies in the middle of the booking.
 */
require dirname(__DIR__) . '/src/bootstrap.php';
require __DIR__ . '/support.php';
require __DIR__ . '/courier_fixtures.php';

$job = json_decode(base64_decode($argv[1]), true, flags: JSON_THROW_ON_ERROR);
$partner = new FakePartner();
$partner->midway = static function () use ($job): void {
    file_put_contents($job['log'], "booked\n", FILE_APPEND | LOCK_EX);
    if ($job['ends']) {
        exit(1);
    }
    usleep(400_000);
};
Gimt\Courier\Partners::use('shiprocket', $partner);
Gimt\Core\Db::value('SELECT 1');
time_sleep_until(max(microtime(true) + 0.001, $job['at']));
$browser = new Browser();
$browser->cookies = $job['cookies'];
echo $browser->send('POST', $job['path'], $job['body'])['status'];
