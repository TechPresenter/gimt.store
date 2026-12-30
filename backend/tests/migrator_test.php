<?php
declare(strict_types=1);

require_once __DIR__ . '/courier_fixtures.php';

use Gimt\Console\Migrator;
use Gimt\Core\Config;
use Gimt\Core\Db;

/** The first minutes after an update: the new files are there, the new tables are not. */
$console = static function (string $command): string {
    exec('"' . PHP_BINARY . '" ' . escapeshellarg(dirname(__DIR__) . '/bin/console.php') . " $command 2>&1", $output, $exit);
    return "$exit " . implode("\n", $output);
};

test('without the tables of the shipping partners the shop works on, and cron makes them', static function () use ($console): void {
    $staff = signIn('super_admin');
    [$order] = parcelOrder(['status' => 'packed']);
    [$other] = parcelOrder(['status' => 'packed']);
    Migrator::runAfterUpdate();
    Db::exec('DROP TABLE courier_events, courier_bookings');
    same(409, $staff->send('GET', "/admin/orders/$order/courier")['status']);
    same(200, $staff->send('GET', '/admin/settings')['status']);
    same(200, $staff->send('POST', "/admin/orders/$order/ship", ['courier' => 'DTDC', 'tracking_number' => 'D1'])['status']);
    same(200, $staff->send('PATCH', '/admin/shipments/' . Db::value('SELECT id FROM shipments WHERE order_id = ?', [$order]), ['status' => 'returned'])['status']);
    same(200, $staff->send('POST', "/admin/orders/$other/cancel", ['reason' => 'Test'])['status']);

    same([], Migrator::runAfterUpdate(), 'the files are the same as last time');
    file_put_contents(Config::storage('schema-' . Config::str('db.name') . '.txt'), 'of the version before');
    $output = $console('cron');
    check(str_starts_with($output, '0 ') && str_contains($output, '2 new tables created'), $output);
    same(2, Db::value("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name LIKE 'courier\\_%'"));
    check(!str_contains($console('cron'), 'new tables'), 'only once');
    check(str_starts_with($console('parcels:follow'), '0 '), 'the command works by itself');
});

test('a file that is still being uploaded makes no table', static function (): void {
    $statements = new ReflectionMethod(Migrator::class, 'statements');
    same(['CREATE TABLE a (b INT)'], $statements->invoke(null, "CREATE TABLE a (b INT); -- done\n"));
    // Everything that MariaDB needs is there, but not the words about the letters.
    try {
        $statements->invoke(null, "CREATE TABLE a (b INT);\nCREATE TABLE c (d VARCHAR(9)) ENGINE=InnoDB");
    } catch (RuntimeException $e) {
        check(str_contains($e->getMessage(), 'upload'), $e->getMessage());
        return;
    }
    throw new RuntimeException('The unfinished table would have been made.');
});

test('the same connection guards its references again', static function (): void {
    Migrator::run();
    same(1, (int) Db::value('SELECT @@FOREIGN_KEY_CHECKS'));
});
