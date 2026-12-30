<?php
declare(strict_types=1);

require_once __DIR__ . '/admin_ops_fixtures.php';

use Gimt\Console\SqlExport;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Security\AuditSeal;
use Gimt\Security\BackupFile;
use Gimt\Security\Backups;
use Gimt\Security\Restore;
use Gimt\Security\Security;
use Gimt\Seed\Seeder;
use Gimt\Support\Auth;
use Gimt\Support\Features;
use Gimt\Support\Search\SearchIndexer;

foreach (['SEED_ADMIN_PASSWORD', 'SEED_CUSTOMER_PASSWORD'] as $key) {
    putenv("$key=" . bin2hex(random_bytes(12))); // never writes to backend/.env
}
ob_start();
Seeder::run(Db::instance());
ob_end_clean();

const OWN_PASSWORD = 'Correct horse 42';
$owner = signIn('super_admin', values: ['password_hash' => Auth::hash(OWN_PASSWORD)]);
$folder = Config::storage('backups');

/** Kinds of values that the shop does not use at present, too. */
Db::pdo()->exec('DROP TABLE IF EXISTS test_types');
Db::pdo()->exec("CREATE TABLE test_types (id INT AUTO_INCREMENT PRIMARY KEY, big BIGINT UNSIGNED, small FLOAT, exact DOUBLE, money DECIMAL(20,6), raw VARBINARY(300), pile LONGBLOB, words LONGTEXT, day DATE, moment DATETIME(6), kinds SET('a','b'),
    twice INT GENERATED ALWAYS AS (id * 2) VIRTUAL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
register_shutdown_function(static fn () => Db::pdo()->exec('DROP TABLE IF EXISTS test_types'));
Db::insert('test_types', ['big' => '18446744073709551615', 'small' => '0.1', 'exact' => '0.30000000000000004', 'money' => '-12345678901234.000001', 'raw' => implode('', array_map(chr(...), range(0, 255))),
    'pile' => random_bytes(1_500_000), 'words' => str_repeat("Zeile \"1\"\\n\r\n\t हिन्दी 😀 \0 ", 40_000), 'day' => '2024-02-29', 'moment' => '2026-01-01 23:59:59.123456', 'kinds' => 'a,b']);
Db::insert('test_types', ['words' => '', 'exact' => 1.0]);
Db::exec("SET SESSION sql_mode = CONCAT(@@sql_mode, ',NO_AUTO_VALUE_ON_ZERO')");
Db::insert('test_types', ['id' => 0, 'words' => 'row 0', 'exact' => '-1e-300']);
Db::insert('address_rules', ['type' => 'block', 'address' => '203.0.113.99', 'first_ip' => inet_pton('::ffff:203.0.113.99'), 'last_ip' => inet_pton('::ffff:203.0.113.99')]);

/** Every table as one hash, whatever the order of its rows. @return array<string, string> */
$everything = static function (): array {
    $hashes = [];
    foreach (Backups::structure(Db::pdo()) as $table => $columns) {
        $rows = array_map(serialize(...), Db::all("SELECT * FROM `$table`"));
        sort($rows);
        $hashes[$table] = count($rows) . ' ' . hash('sha256', implode("\n", $rows));
    }
    return $hashes;
};
/** A restore itself rings the bell and sends a mail. */
$silence = static fn (): array => [Db::exec("DELETE FROM notifications WHERE type = 'security'"), Db::exec("DELETE FROM email_outbox WHERE subject LIKE '%Security:%'")];
$row = static fn (int $id): array => Db::one('SELECT * FROM backups WHERE id = ?', [$id]);
$differ = static fn (array $a, array $b): array => array_keys(array_diff_assoc($a, $b) + array_diff_assoc($b, $a));
/** Tables that a restore leaves as they are, and those that it empties. */
$kept = [...(new ReflectionClassConstant(Restore::class, 'OWN'))->getValue(), ...(new ReflectionClassConstant(Restore::class, 'KEPT'))->getValue()];
$emptied = (new ReflectionClassConstant(Restore::class, 'EMPTIED'))->getValue();

test('a backup holds every table and row, and nothing readable', static function () use ($row, $folder): void {
    $backup = $row(Backups::make('person'));
    $structure = Backups::structure(Db::pdo());
    // Its own row was added before the picture of the database was taken.
    $rows = array_sum(array_map(static fn (string $table): int => Db::value("SELECT COUNT(*) FROM `$table`"), array_keys($structure)));
    same(['ready', count($structure), $rows], [$backup['state'], $backup['tables_count'], $backup['rows_count']]);
    check(count($structure) > 90 && $rows > 1000 && $backup['checked_at'] !== null, "$rows rows");
    $path = Backups::path($backup);
    same([$backup['size'], $backup['sha256']], [filesize($path), hash_file('sha256', $path)]);
    foreach (['products', 'super_admin', '@ops.test', 'INSERT'] as $word) {
        check(!str_contains(file_get_contents($path), $word), "\"$word\" can be read in the file");
    }
    same("Require all denied\n", file_get_contents("$folder/.htaccess"));
});

test('the export for another server fills an empty database with the same, and leaves out what belongs to this one', static function () use ($everything, $differ): void {
    $refused = static function (string $path): string {
        try {
            SqlExport::write($path);
        } catch (RuntimeException $e) {
            return $e->getMessage();
        }
        return 'written';
    };
    is_dir(Config::media()) || mkdir(Config::media(), 0775, true);
    foreach ([Config::media('shop.sql'), Config::root('public/shop.sql')] as $path) {
        check(str_contains($refused($path), 'open to everybody') && !is_file($path), $path);
    }
    $path = Config::storage('shop.sql');
    ['tables' => $tables, 'size' => $size] = SqlExport::write($path);
    check(str_contains($refused($path), 'not overwritten'), 'a second time');
    same([count(Backups::structure(Db::pdo())), filesize($path)], [$tables, $size]);
    $sql = file_get_contents($path);
    unlink($path);
    same(0, preg_match('/DEFINER|CREATE DATABASE|^USE |^DROP|sandbox/mi', preg_replace("/'(?:[^'\\\\]++|\\\\.|'')*+'/s", "''", $sql)), 'nothing that needs special rights');

    [$here, $there] = [$everything(), Config::str('db.name') . '_import'];
    Db::pdo()->exec("DROP DATABASE IF EXISTS `$there`");
    Db::pdo()->exec("CREATE DATABASE `$there` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci");
    Db::pdo()->exec("USE `$there`");
    try {
        // Without the four settings at the top, as when phpMyAdmin goes on after a pause: foreign keys are checked.
        foreach (array_slice(array_filter(array_map(trim(...), explode(";\n", $sql)), 'strlen'), 4) as $statement) {
            str_contains($statement, 'foreign_key_checks') || Db::pdo()->exec($statement);
        }
        $copy = $everything();
    } finally {
        Db::pdo()->exec('USE `' . Config::str('db.name') . '`');
        Db::pdo()->exec("DROP DATABASE `$there`");
    }
    $empty = '0 ' . hash('sha256', '');
    same([$empty], array_values(array_unique(array_intersect_key($copy, array_flip(SqlExport::EMPTY)))), 'only the structure');
    same([], array_diff(SqlExport::EMPTY, array_keys($here)), 'tables that no longer exist');
    same([], array_values(array_diff($differ($here, $copy), SqlExport::EMPTY)), 'all others are the same');
});

test('without a number for the free room a backup is made all the same', static function () use ($row): void {
    Config::override(['app.shared_hosting' => '1']);
    same(null, Backups::freeSpace());
    $backup = $row(Backups::make('person'));
    Config::override(['app.shared_hosting' => '']);
    check($backup['state'] === 'ready' && Backups::freeSpace() > 0, 'made');
    Backups::delete($backup);
});

test('a file that is damaged, cut, mixed up or from elsewhere is refused', static function () use ($row, $folder): void {
    $backup = Db::one("SELECT * FROM backups WHERE state = 'ready' LIMIT 1");
    $good = file_get_contents(Backups::path($backup));
    $length = unpack('N', substr($good, 24, 4))[1] + 20;
    check(strlen($good) > 24 + $length, 'more than one piece');
    [$head, $first, $rest] = [substr($good, 0, 24), substr($good, 24, $length), substr($good, 24 + $length)];
    $flip = static fn (int $at): string => substr_replace($good, chr(ord($good[$at]) ^ 1), $at, 1);
    foreach ([
        'first byte' => $flip(0), 'random bytes' => $flip(12), 'a length' => $flip(27), 'a tag' => $flip(30), 'the middle' => $flip(intdiv(strlen($good), 2)), 'last byte' => $flip(strlen($good) - 1),
        'cut' => substr($good, 0, -1), 'last piece gone' => $head . $first, 'first piece gone' => $head . $rest, 'other order' => $head . $rest . $first, 'longer' => $good . 'x', 'empty' => '', 'only the head' => $head, 'a text' => str_repeat('hello ', 100),
    ] as $what => $bytes) {
        file_put_contents("$folder/bad", $bytes);
        try {
            Backups::readBack("$folder/bad");
        } catch (RuntimeException) {
            continue;
        }
        throw new RuntimeException("accepted: $what");
    }
    file_put_contents("$folder/bad", $good);
    Config::override(['app.key' => str_repeat('cd', 32)]);
    try {
        Backups::readBack("$folder/bad");
        $message = 'nothing';
    } catch (RuntimeException $e) {
        $message = $e->getMessage();
    } finally {
        Config::override(['app.key' => str_repeat('ab', 32)]);
        unlink("$folder/bad");
    }
    check(str_contains($message, 'APP_KEY'), $message);
});

test('checking a damaged backup marks it and makes an incident', static function () use ($row, $owner): void {
    $backup = $row(Backups::make('person'));
    $path = Backups::path($backup);
    $good = file_get_contents($path);
    file_put_contents($path, substr_replace($good, 'xxxx', 5000, 4));
    $items = array_column($owner->send('POST', "/admin/security/backups/{$backup['id']}/check")['data']['items'], null, 'id');
    same(['failed', null], [$items[$backup['id']]['state'], $items[$backup['id']]['checked_at']]);
    same(1, Db::value("SELECT COUNT(*) FROM security_incidents WHERE kind = 'backup_failed' AND topic = ?", [(string) $backup['id']]));
    file_put_contents($path, $good);
    same('ready', array_column($owner->send('POST', "/admin/security/backups/{$backup['id']}/check")['data']['items'], null, 'id')[$backup['id']]['state']);
    Backups::delete($backup);
});

test('after a restore every table is as it was, but protection and history are not set back', static function () use ($owner, $everything, $row, $differ, $kept, $emptied, $silence): void {
    $me = userOf($owner);
    $fired = Db::insert('users', ['name' => 'Fired', 'email' => 'fired@ops.test', 'password_hash' => 'old', 'role' => 'manager']);
    $helper = Db::insert('users', ['name' => 'Helper', 'email' => 'helper@ops.test', 'password_hash' => 'old', 'role' => 'support', 'updated_at' => '2026-01-01 00:00:00']);
    $campaign = Db::insert('email_campaigns', ['name' => 'Running', 'design' => [], 'rules' => [], 'status' => 'sending']);
    Db::insert('email_outbox', ['to_email' => 'x@shop.test', 'subject' => 'Queued then', 'html' => 'x']);
    Db::insert('audit_logs', ['action' => 'test.old', 'created_at' => '2026-01-01 10:00:00']);
    Db::exec('UPDATE audit_logs SET created_at = created_at - INTERVAL 1 HOUR');
    AuditSeal::restart();
    $silence();
    $then = $everything();
    $id = Backups::make('person', $me);

    // A week of work, and somebody who breaks everything.
    Db::exec("UPDATE users SET role = 'customer', password_hash = 'new' WHERE id = ?", [$fired]);
    Db::exec("UPDATE users SET role = 'manager', password_hash = 'changed', status = 'blocked', email = 'helper2@ops.test' WHERE id = ?", [$helper]);
    $new = Db::insert('users', ['name' => 'New colleague', 'email' => 'new@ops.test', 'password_hash' => 'n', 'role' => 'support']);
    $customer = Db::insert('users', ['name' => 'New customer', 'email' => 'nc@ops.test', 'password_hash' => 'n']);
    Db::insert('sign_ins', ['user_id' => $new, 'email' => 'new@ops.test', 'result' => 'ok']);
    Db::insert('staff_security', ['user_id' => $me, 'job_title' => 'Boss']);
    Db::exec("UPDATE email_outbox SET status = 'sent' WHERE subject = 'Queued then'");
    Db::insert('settings', ['setting_key' => 'security_test', 'value' => '{"a": 1}']);
    Db::exec("INSERT INTO counters (name, value) VALUES ('order', 999999) ON DUPLICATE KEY UPDATE value = 999999");
    startSession($me, Auth::ADMIN);
    Db::pdo()->exec('SET foreign_key_checks = 0');
    Db::exec('DELETE FROM products WHERE id % 2 = 0');
    Db::exec('DELETE FROM orders');
    Db::exec("UPDATE products SET name = 'broken', price = 1");
    Db::exec('DELETE FROM test_types');
    Db::pdo()->exec('SET foreign_key_checks = 1');
    $product = makeProduct();
    features(['wishlist' => false]);
    SearchIndexer::reindex(); // a restore ends with it
    $before = $everything();

    $answer = $owner->send('POST', "/admin/security/backups/$id/restore", ['password' => OWN_PASSWORD, 'confirm' => 'RESTORE']);
    same(200, $answer['status'], json_encode($answer['error']));
    $silence();
    $now = $everything();

    $exceptions = [...$kept, ...$emptied, 'users', 'counters', 'settings', 'email_campaigns', 'test_schema'];
    same([], array_values(array_diff($differ($then, $now), $exceptions)), 'tables that are not as they were');
    same([], array_intersect($differ($before, $now), ['address_rules', 'audit_seals', 'email_outbox', 'whatsapp_outbox', 'staff_roles', 'password_history', 'staff_security', 'sign_ins']), 'these were not touched');
    check(in_array('products', $differ($before, $now), true), 'the products are back');

    same('customer', Db::value('SELECT role FROM users WHERE id = ?', [$fired]), 'who was thrown out stays out');
    same(['email' => 'helper2@ops.test', 'password_hash' => 'changed', 'role' => 'manager', 'status' => 'blocked', 'updated_at' => '2026-01-01 00:00:00'], Db::one('SELECT email, password_hash, role, status, updated_at FROM users WHERE id = ?', [$helper]));
    same('New colleague', Db::value('SELECT name FROM users WHERE id = ?', [$new]));
    same(null, Db::value('SELECT 1 FROM users WHERE id = ?', [$customer]));
    same([999999, 'paused', '{"a": 1}'], [Db::value("SELECT value FROM counters WHERE name = 'order'"), Db::value('SELECT status FROM email_campaigns WHERE id = ?', [$campaign]), Db::value("SELECT value FROM settings WHERE setting_key = 'security_test'")]);

    same([$me], Db::column('SELECT user_id FROM sessions'), 'only this browser is signed in');
    same(200, $owner->send('GET', '/admin/me')['status']);
    same([true, true], [Features::on('shop_open'), Features::on('wishlist')]);
    same('intact', AuditSeal::verify()['state']);
    same([1, 'high'], [Db::value("SELECT COUNT(*) FROM audit_logs WHERE action = 'backup.restore'"), Db::value("SELECT severity FROM security_incidents WHERE kind = 'restore'")]);
    check(makeProduct() > $product, 'numbers are not used twice');

    // The state from before was kept: putting that back undoes the restore.
    $undo = Db::value("SELECT id FROM backups WHERE reason = 'restore' ORDER BY id DESC LIMIT 1");
    Restore::run(Backups::path($row($undo)), 'the one before', null);
    $silence();
    same([], array_values(array_diff($differ($before, $everything()), $exceptions)));
    same(0, Db::value('SELECT COUNT(*) FROM sessions'), 'from the console nobody stays signed in');
});

/** @return list<string> foreign keys that point to nothing */
$dangling = static function (): array {
    $broken = [];
    foreach (Db::all('SELECT table_name AS t, column_name AS c, referenced_table_name AS r, referenced_column_name AS rc FROM information_schema.key_column_usage WHERE table_schema = DATABASE() AND referenced_table_name IS NOT NULL') as $key) {
        $count = Db::value("SELECT COUNT(*) FROM `{$key['t']}` t LEFT JOIN `{$key['r']}` r ON r.`{$key['rc']}` = t.`{$key['c']}` WHERE t.`{$key['c']}` IS NOT NULL AND r.`{$key['rc']}` IS NULL");
        $count === 0 || $broken[] = "{$key['t']}.{$key['c']}: $count";
    }
    return $broken;
};

test('no row points to nothing afterwards', static function () use ($dangling): void {
    // Orders of the demo were deleted by hand above; only what a restore itself leaves counts.
    $id = Db::value("SELECT MAX(id) FROM backups WHERE reason = 'person' AND state = 'ready'");
    Restore::run(Backups::path(Db::one('SELECT * FROM backups WHERE id = ?', [$id])), 'the good one', null);
    same([], $dangling());
});

/** Writes a file like Backups does, with one row changed by $change. */
$forge = static function (string $path, callable $change): void {
    $tables = Backups::structure(Db::pdo());
    $file = BackupFile::create($path);
    $file->write(['format' => 1, 'tables' => $tables]);
    foreach (array_keys($tables) as $table) {
        $rows = $change($table, array_map(static fn (array $row): array => array_values(array_map(static fn (mixed $v): mixed => is_string($v) && !mb_check_encoding($v, 'UTF-8') ? null : $v, $row)), $table === 'test_types' ? [] : Db::all("SELECT * FROM `$table`")));
        $file->write(['table' => $table]);
        array_map($file->write(...), $rows);
        $file->write(['end' => $table, 'rows' => count($rows)]);
    }
    $file->write(['done' => true]);
    $file->finish();
};

test('a failure half-way changes nothing and opens the shop again', static function () use ($everything, $forge, $folder, $differ): void {
    Config::override(['app.env' => 'production']);
    $before = $everything();
    // The last table comes twice: everything else is already loaded when the database refuses it.
    $forge("$folder/twice", static fn (string $table, array $rows): array => $table === 'whatsapp_rules' ? [] : ($table === 'vendors' ? [...$rows, $rows[0]] : $rows));
    $e = throws('conflict', static fn () => Restore::run("$folder/twice", 'a bad one', null));
    check(str_contains($e->getMessage(), 'nothing was changed'), $e->getMessage());
    unlink("$folder/twice");
    same([], array_values(array_diff($differ($before, $everything()), ['backups', 'settings'])));
    same(true, Features::on('shop_open'));
    same(false, Security::isLocked('backup'));
    Config::override(['app.env' => 'local']);
});

test('a backup of another version of the tables is refused by name', static function () use ($row): void {
    $backup = $row(Db::value("SELECT MAX(id) FROM backups WHERE state = 'ready'"));
    Db::pdo()->exec('ALTER TABLE faqs ADD COLUMN extra INT NULL');
    try {
        $e = throws('conflict', static fn () => Restore::run(Backups::path($backup), 'an old one', null));
        check(str_contains($e->getMessage(), 'faqs') && str_contains($e->getMessage(), 'another version'), $e->getMessage());
    } finally {
        Db::pdo()->exec('ALTER TABLE faqs DROP COLUMN extra');
    }
});

test('on a new server the history comes from the backup, too', static function () use ($row, $folder, $dangling): void {
    Db::exec("UPDATE audit_logs SET created_at = created_at - INTERVAL 1 HOUR");
    AuditSeal::restart();
    $audit = Db::all('SELECT * FROM audit_logs ORDER BY id');
    Db::insert('email_outbox', ['to_email' => 'x@shop.test', 'subject' => 'Waiting', 'html' => 'x']);
    copy(Backups::path($row(Backups::make('person'))), "$folder/moved");
    // The new server: an owner who has just installed it, and nothing else that is known.
    Db::exec('DELETE FROM backups');
    Db::exec('DELETE FROM audit_logs');
    Db::exec('DELETE FROM audit_seals');
    AuditSeal::forgetEnd();
    Db::insert('users', ['name' => 'Installer', 'email' => 'installer@ops.test', 'password_hash' => '!', 'role' => 'super_admin']);
    Restore::run("$folder/moved", 'the moved one', null);
    unlink("$folder/moved");
    same($audit, Db::all('SELECT * FROM audit_logs WHERE id <= ? ORDER BY id', [max(array_column($audit, 'id'))]));
    same('intact', AuditSeal::verify()['state']);
    same(null, Db::value("SELECT 1 FROM users WHERE email = 'installer@ops.test'"));
    same('failed', Db::value("SELECT status FROM email_outbox WHERE subject = 'Waiting'"));
    same([], $dangling());
});

test('nothing that visitors write during a restore is lost', static function () use ($row, $folder): void {
    $id = Backups::make('person');
    $stop = "$folder/stop";
    $writer = proc_open([PHP_BINARY, __DIR__ . '/security_writer.php', $stop], [1 => ['file', "$folder/written", 'w']], $pipes, null, getenv());
    usleep(600_000);
    Restore::run(Backups::path($row($id)), 'the one of a moment ago', null);
    usleep(200_000);
    touch($stop);
    same(0, proc_close($writer));
    $written = array_map(intval(...), file("$folder/written", FILE_IGNORE_NEW_LINES));
    $rows = Backups::contents(Backups::path($row(Db::value("SELECT MAX(id) FROM backups WHERE reason = 'restore'"))));
    $saved = [];
    foreach ($rows as $table => $values) {
        $table === 'contact_messages' && $saved[] = $values[0];
    }
    $present = Db::column('SELECT id FROM contact_messages');
    check(count($written) > 20 && array_intersect($written, $saved) !== [] && array_intersect($written, $present) !== [], count($written) . ' written, before and after');
    same([], array_values(array_diff($written, $saved, $present)));
    array_map(unlink(...), [$stop, "$folder/written"]);
});

test('the schedule makes one when it is time, keeps the newest, and waits after a failure', static function () use ($folder): void {
    Backups::saveSchedule(1, 2);
    $foreign = count(glob("$folder/*.gimtbackup")) - Db::value("SELECT COUNT(*) FROM backups WHERE state = 'ready'"); // of the "new server"
    Db::exec('UPDATE backups SET created_at = NOW() - INTERVAL 2 DAY');
    same([true, false], [Backups::runSchedule(), Backups::runSchedule()]);
    same(2, Db::value("SELECT COUNT(*) FROM backups WHERE state = 'ready'"));
    same(2, count(glob("$folder/*.gimtbackup")) - $foreign, 'files of the others are gone, too');
    Db::exec('UPDATE backups SET created_at = NOW() - INTERVAL 2 DAY');
    Backups::saveSchedule(3, 2);
    same(false, Backups::runSchedule());
    Backups::saveSchedule(0, 2);
    same(false, Backups::runSchedule());
    Backups::saveSchedule(1, 2);
    Db::insert('backups', ['file' => 'x', 'reason' => 'schedule', 'state' => 'failed']);
    same(false, Backups::runSchedule(), 'not every minute after a failure');
});

test('a crash leaves neither a closed shop nor a backup that is "being made"', static function (): void {
    Security::saveOptions('restore', ['switch' => true]);
    features(['shop_open' => false]);
    $id = Db::insert('backups', ['file' => 'crashed.gimtbackup', 'reason' => 'person']);
    same(false, Features::on('shop_open'));
    Backups::settle();
    same([true, 'failed'], [Features::on('shop_open'), Db::value('SELECT state FROM backups WHERE id = ?', [$id])]);
});

test('the panel asks for password and confirmation, and only lets a Super Admin restore', static function (): void {
    $owner = signIn('super_admin', values: ['password_hash' => Auth::hash(OWN_PASSWORD)]);
    $list = $owner->send('POST', '/admin/security/backups')['data'];
    $id = $list['items'][0]['id'];
    same(['ready', Db::value('SELECT name FROM users WHERE id = ?', [userOf($owner)])], [$list['items'][0]['state'], $list['items'][0]['by']]);
    $url = "/admin/security/backups/$id";
    $second = $owner->send('POST', '/admin/security/backups')['data']['items'][0]['id'];
    $path = static fn (int $id): string => Backups::path(Db::one('SELECT * FROM backups WHERE id = ?', [$id]));
    copy($path($id), $path($second));
    $swapped = $owner->send('POST', "/admin/security/backups/$second/restore", ['password' => OWN_PASSWORD, 'confirm' => 'RESTORE']);
    same(409, $swapped['status'], 'a good file, but of another backup');
    check(str_contains($swapped['error']['message'], 'not the file that was written'), $swapped['error']['message']);
    same(true, Features::on('shop_open'));
    Backups::delete(Db::one('SELECT * FROM backups WHERE id = ?', [$second]));
    same(['confirm'], array_keys($owner->send('POST', "$url/restore", ['password' => OWN_PASSWORD, 'confirm' => 'restore'])['error']['fields']));
    same(['password'], array_keys($owner->send('POST', "$url/restore", ['password' => 'wrong', 'confirm' => 'RESTORE'])['error']['fields']));
    same(422, $owner->send('DELETE', $url)['status']);
    $file = $owner->send('GET', "$url/download")['response'];
    same(['application/octet-stream', Db::value('SELECT sha256 FROM backups WHERE id = ?', [$id])], [$file->getHeader('Content-Type'), hash('sha256', $file->content())]);
    same(1, Db::value("SELECT COUNT(*) FROM audit_logs WHERE action = 'backup.download'"));

    $owner->send('POST', '/admin/roles', ['label' => 'Guard', 'permissions' => ['staff' => 'edit']]);
    $owner->send('POST', '/admin/roles', ['label' => 'Watcher', 'permissions' => ['staff' => 'view']]);
    $roles = Db::pairs('SELECT label, name FROM staff_roles');
    $guard = signIn($roles['Guard'], values: ['password_hash' => Auth::hash(OWN_PASSWORD)]);
    same(403, $guard->send('POST', "$url/restore", ['password' => OWN_PASSWORD, 'confirm' => 'RESTORE'])['status']);
    $watcher = signIn($roles['Watcher']);
    same([200, 403, 403], [$watcher->send('GET', '/admin/security/backups')['status'], $watcher->send('GET', "$url/download")['status'], $watcher->send('POST', '/admin/security/backups')['status']]);

    $other = Db::connect(Config::str('db.name'));
    $name = 'gimt-backup-' . substr(hash('sha256', Config::str('db.name')), 0, 16);
    $other->query("SELECT GET_LOCK('$name', 0)")->fetchColumn();
    same([409, 409], [$owner->send('POST', '/admin/security/backups')['status'], $owner->send('POST', "$url/restore", ['password' => OWN_PASSWORD, 'confirm' => 'RESTORE'])['status']], 'one after the other');
    $other = null;
    usleep(100_000);
    same([200, false], [$owner->send('DELETE', $url, ['password' => OWN_PASSWORD])['status'], is_file(Config::storage("backups/{$list['items'][0]['id']}"))]);
    same(null, Db::value('SELECT 1 FROM backups WHERE id = ?', [$id]));
    same(422, $owner->send('PUT', '/admin/security/backups/schedule', ['every_days' => 31, 'keep' => 0])['status']);
    same(['every_days' => 7, 'keep' => 5], $owner->send('PUT', '/admin/security/backups/schedule', ['every_days' => 7, 'keep' => 5])['data']['schedule']);
    $fewer = ['every_days' => 7, 'keep' => 4];
    same(422, $owner->send('PUT', '/admin/security/backups/schedule', $fewer)['status'], 'keeping fewer deletes some');
    same(200, $owner->send('PUT', '/admin/security/backups/schedule', $fewer + ['password' => OWN_PASSWORD])['status']);
});
