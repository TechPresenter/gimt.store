<?php
declare(strict_types=1);

/** A visitor who writes messages all the time, started by security_backup_test.php. Prints the id of each one that was accepted, until the file argv[1] exists. */
require dirname(__DIR__) . '/src/bootstrap.php';

use Gimt\Core\Db;

for ($end = time() + 60; !is_file($argv[1]) && time() < $end; usleep(3000)) {
    echo Db::insert('contact_messages', ['name' => 'Writer', 'email' => 'writer@shop.test', 'subject' => 'Hello', 'message' => 'Hello']), "\n";
}
