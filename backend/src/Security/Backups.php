<?php
declare(strict_types=1);

namespace Gimt\Security;

use Generator;
use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Crypto;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use PDO;
use RuntimeException;
use Throwable;

/**
 * Encrypted copies of the whole database in storage/backups, written by PHP itself. Every new one is read back before it
 * counts. Pictures and e-book files are not in them, and neither is backend/.env, without which they cannot be read.
 */
final class Backups
{
    public const NO_KEY = 'Backups are encrypted, but this server has no APP_KEY. Run "php bin/console.php key:generate" on the server and put the line into backend/.env.';
    private const DEFAULTS = ['every_days' => 1, 'keep' => 14];
    private const FORMAT = 1;
    private const WORK = 'backup';
    /** After a failure cron waits this long, instead of trying every minute. */
    private const RETRY_HOURS = 6;
    private const BINARY = ['binary', 'varbinary', 'tinyblob', 'blob', 'mediumblob', 'longblob'];
    private const DAMAGED = 'This backup is not complete.';

    // ── Schedule ────────────────────────────────────────────

    /** @return array{every_days: int, keep: int} every_days 0 = only by hand */
    public static function schedule(): array
    {
        return Security::options('backups', self::DEFAULTS);
    }

    public static function saveSchedule(int $everyDays, int $keep): void
    {
        Security::saveOptions('backups', ['every_days' => $everyDays, 'keep' => $keep]);
    }

    /** For cron: makes a backup when it is time for one. False = not yet. */
    public static function runSchedule(): bool
    {
        ['every_days' => $days] = self::schedule();
        if (!Security::ready() || $days === 0 || !Crypto::isReady()) {
            return false;
        }
        // An hour of tolerance, so that a daily backup does not come later every day.
        $isDone = Db::value("SELECT 1 FROM backups WHERE state = 'ready' AND reason <> 'restore' AND created_at > NOW() - INTERVAL ? HOUR LIMIT 1", [$days * 24 - 1]) !== null;
        $isTried = Db::value("SELECT 1 FROM backups WHERE reason = 'schedule' AND created_at > NOW() - INTERVAL ? HOUR LIMIT 1", [self::RETRY_HOURS]) !== null;
        if ($isDone || $isTried || Security::isLocked(self::WORK)) {
            return false;
        }
        self::make('schedule');
        return true;
    }

    // ── Making, checking, deleting ──────────────────────────

    /**
     * Makes a backup and reads it back.
     *
     * @param 'schedule'|'person'|'restore' $reason "restore": of the present state, before another one is put back
     * @return int its id
     * @throws ApiException conflict with the reason when it did not work
     */
    public static function make(string $reason, ?int $userId = null): int
    {
        return self::alone(static function () use ($reason, $userId): int {
            $file = date('Y-m-d-His') . '-' . bin2hex(random_bytes(4)) . '.gimtbackup';
            $path = self::folder() . "/$file";
            $id = Db::insert('backups', ['file' => $file, 'reason' => $reason, 'user_id' => $userId]);
            try {
                self::checkSpace();
                $written = self::write($path);
                self::compare($written, self::readBack($path));
                Db::update('backups', $written + ['state' => 'ready', 'checked_at' => date('Y-m-d H:i:s')], ['id' => $id]);
            } catch (Throwable $e) {
                $why = self::reason($e);
                is_file($path) && unlink($path);
                Db::update('backups', ['state' => 'failed', 'error' => mb_substr($why, 0, 300)], ['id' => $id]);
                if ($reason !== 'restore') {
                    Incidents::report('backup_failed', '', 'high', 'A backup could not be made', $why);
                }
                throw ApiException::conflict("The backup could not be made. $why");
            }
            // While another backup is put back, every table but "backups" is locked, and nothing may be thrown away.
            if ($reason !== 'restore') {
                Incidents::settle('backup_failed', '', 'A later backup worked.');
                self::tidy();
            }
            return $id;
        });
    }

    /** Reads a backup again from its first to its last byte. A damaged one is marked and reported. */
    public static function check(array $backup): void
    {
        self::alone(static function () use ($backup): void {
            try {
                self::compare($backup, self::readBack(self::path($backup)));
                Db::update('backups', ['state' => 'ready', 'error' => null, 'checked_at' => date('Y-m-d H:i:s')], ['id' => $backup['id']]);
            } catch (Throwable $e) {
                $why = self::reason($e);
                Db::update('backups', ['state' => 'failed', 'error' => mb_substr($why, 0, 300), 'checked_at' => null], ['id' => $backup['id']]);
                Incidents::report('backup_failed', (string) $backup['id'], 'high', 'A backup is damaged', 'The backup of ' . self::name($backup) . ": $why");
            }
        });
    }

    public static function delete(array $backup): void
    {
        self::alone(static function () use ($backup): void {
            is_file(self::path($backup)) && unlink(self::path($backup));
            Db::delete('backups', ['id' => $backup['id']]);
        });
    }

    /** Backups and restores never overlap, in whatever process they run. They go on when the browser is closed. */
    public static function alone(callable $work): mixed
    {
        Crypto::isReady() || throw ApiException::conflict(self::NO_KEY);
        Security::lock(self::WORK) || throw ApiException::conflict('A backup is being made or put back at the moment. Please wait a little.');
        ignore_user_abort(true);
        set_time_limit(0);
        try {
            // Some servers hang up after a minute without a question, and this connection holds the lock.
            Db::exec('SET SESSION wait_timeout = 28800');
            return $work();
        } finally {
            Security::unlock(self::WORK);
        }
    }

    /** Puts right what a crash has left: backups "in work", and a shop closed for a restore. For the list and cron. */
    public static function settle(): void
    {
        if (Security::isLocked(self::WORK)) {
            return;
        }
        Restore::reopen();
        foreach (Db::all("SELECT * FROM backups WHERE state = 'working'") as $backup) {
            is_file(self::path($backup)) && unlink(self::path($backup));
            Db::update('backups', ['state' => 'failed', 'error' => 'The server stopped while this backup was made.'], ['id' => $backup['id']]);
        }
    }

    public static function path(array $backup): string
    {
        return Config::storage('backups/' . basename($backup['file']));
    }

    /** "3 Dec 2026, 02:10" */
    public static function name(array $backup): string
    {
        return date('j M Y, H:i', strtotime($backup['created_at']));
    }

    /** Bytes. null = not known: on shared hosting PHP sees the disk of the whole machine, not what is left of the plan. */
    public static function freeSpace(): ?int
    {
        return Config::str('app.shared_hosting') === '1' || !function_exists('disk_free_space') ? null : (int) disk_free_space(self::folder());
    }

    public static function databaseSize(): int
    {
        return (int) Db::value('SELECT SUM(data_length + index_length) FROM information_schema.tables WHERE table_schema = DATABASE()');
    }

    // ── Contents ────────────────────────────────────────────

    /**
     * Every row of a backup file as table => values, checked on the way. Returns what the file says about itself.
     *
     * @return Generator<string, list<mixed>, void, array{tables: array<string, array<string, string>>, rows: array<string, int>, sha256: string}>
     */
    public static function contents(string $path): Generator
    {
        $records = BackupFile::read($path);
        $head = $records->current();
        if (($head['format'] ?? null) !== self::FORMAT) {
            throw new RuntimeException('This backup was made by another version of the shop.');
        }
        $rows = [];
        $table = null;
        $isComplete = false;
        for ($records->next(); $records->valid(); $records->next()) {
            $record = $records->current();
            if (array_is_list($record)) {
                if ($table === null || count($record) !== count($head['tables'][$table])) {
                    throw new RuntimeException(self::DAMAGED);
                }
                $rows[$table]++;
                yield $table => $record;
            } elseif (isset($record['table']) && $table === null && isset($head['tables'][$record['table']]) && !isset($rows[$record['table']])) {
                $table = $record['table'];
                $rows[$table] = 0;
            } elseif (isset($record['end']) && $record['end'] === $table && $record['rows'] === $rows[$table]) {
                $table = null;
            } elseif (isset($record['done']) && $table === null) {
                $isComplete = true;
            } else {
                throw new RuntimeException(self::DAMAGED);
            }
        }
        if (!$isComplete || array_diff_key($head['tables'], $rows) !== []) {
            throw new RuntimeException(self::DAMAGED);
        }
        return ['tables' => $head['tables'], 'rows' => $rows, 'sha256' => $records->getReturn()];
    }

    /** Reads a whole file. @return array{tables: array<string, array<string, string>>, rows: array<string, int>, sha256: string} */
    public static function readBack(string $path): array
    {
        $rows = self::contents($path);
        while ($rows->valid()) {
            $rows->next();
        }
        return $rows->getReturn();
    }

    /**
     * Tables and columns of the database, as far as they matter for putting rows back. Written the same way by every
     * version of MariaDB and MySQL. Columns that the database computes by itself are left out.
     *
     * @return array<string, array<string, string>> table => column => type
     */
    public static function structure(PDO $connection): array
    {
        $structure = [];
        $columns = $connection->query(
            "SELECT c.table_name AS tab, c.column_name AS col, c.column_type AS type, c.is_nullable AS is_null, c.extra AS extra
             FROM information_schema.columns c JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name
             WHERE c.table_schema = DATABASE() AND t.table_type = 'BASE TABLE' ORDER BY c.table_name, c.ordinal_position",
        )->fetchAll();
        foreach ($columns as ['tab' => $table, 'col' => $column, 'type' => $type, 'is_null' => $isNull, 'extra' => $extra]) {
            if (!preg_match('/\b(GENERATED|VIRTUAL|PERSISTENT|STORED)\b/i', preg_replace('/DEFAULT_GENERATED/i', '', $extra))) {
                $type = preg_replace(['/^((?:tiny|small|medium|big)?int)\(\d+\)/', '/^json$/'], ['$1', 'longtext'], $type);
                $structure[$table][$column] = $type . ($isNull === 'YES' ? ' null' : '');
            }
        }
        return $structure;
    }

    /** `name`, for tables and columns that come from the database itself. */
    public static function quoted(string $name): string
    {
        return '`' . str_replace('`', '``', $name) . '`';
    }

    public static function isBinary(string $type): bool
    {
        return in_array(strtok($type, '( '), self::BINARY, true);
    }

    /** What may be shown to staff. Everything unexpected goes to the log instead. */
    public static function reason(Throwable $e): string
    {
        if ($e instanceof ApiException || $e::class === RuntimeException::class) {
            return $e->getMessage();
        }
        Logger::exception($e);
        return 'Something went wrong on the server. The details are in storage/logs.';
    }

    /** A connection of its own: it sees all tables as they were at one moment, while the shop goes on. */
    public static function snapshot(): PDO
    {
        $snapshot = Db::connect(Config::str('db.name'));
        // Rows arrive one by one instead of a whole table at once. PHP 8.4 has moved the constant.
        $snapshot->setAttribute(defined('Pdo\Mysql::ATTR_USE_BUFFERED_QUERY') ? constant('Pdo\Mysql::ATTR_USE_BUFFERED_QUERY') : PDO::MYSQL_ATTR_USE_BUFFERED_QUERY, false);
        $snapshot->exec('SET SESSION net_write_timeout = 600');
        $snapshot->exec('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
        $snapshot->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT');
        return $snapshot;
    }

    /**
     * The rows of a table as lists. Binary values are in base64.
     *
     * @param array<string, string> $columns from structure()
     */
    public static function rows(PDO $connection, string $table, array $columns): Generator
    {
        $binary = array_keys(array_filter(array_values($columns), self::isBinary(...)));
        // A FLOAT would be sent rounded; as a DOUBLE it is exact.
        $list = array_map(static fn (string $name, string $type): string => str_starts_with($type, 'float') ? self::quoted($name) . ' + 0e0' : self::quoted($name), array_keys($columns), $columns);
        $statement = $connection->prepare('SELECT ' . implode(', ', $list) . ' FROM ' . self::quoted($table));
        $statement->execute();
        while ($row = $statement->fetch(PDO::FETCH_NUM)) {
            foreach ($binary as $index) {
                $row[$index] = $row[$index] === null ? null : base64_encode($row[$index]);
            }
            yield $row;
        }
        $statement->closeCursor();
    }

    // ── Internals ───────────────────────────────────────────

    /** @return array{size: int, sha256: string, tables_count: int, rows_count: int} columns of backups */
    private static function write(string $path): array
    {
        $snapshot = self::snapshot();
        $structure = self::structure($snapshot);
        $file = BackupFile::create($path);
        try {
            $file->write(['format' => self::FORMAT, 'database' => Config::str('db.name'), 'made_at' => date(DATE_ATOM), 'tables' => $structure]);
            $total = 0;
            foreach ($structure as $table => $columns) {
                $file->write(['table' => $table]);
                $rows = 0;
                foreach (self::rows($snapshot, $table, $columns) as $row) {
                    $file->write($row);
                    $rows++;
                }
                $file->write(['end' => $table, 'rows' => $rows]);
                $total += $rows;
            }
            $file->write(['done' => true]);
            return $file->finish() + ['tables_count' => count($structure), 'rows_count' => $total];
        } finally {
            $file->abandon();
        }
    }

    /** Does the file hold what is known about it? @param array{sha256: string, tables_count: int, rows_count: int} $known */
    public static function compare(array $known, array $found): void
    {
        if (!hash_equals((string) $known['sha256'], $found['sha256'])) {
            throw new RuntimeException('This is not the file that was written: its checksum is another one.');
        }
        if ($known['tables_count'] !== count($found['tables']) || $known['rows_count'] !== array_sum($found['rows'])) {
            throw new RuntimeException(self::DAMAGED);
        }
    }

    /** Keeps the newest, as chosen, and forgets failures after a month. The backup just made is among the newest. */
    private static function tidy(): void
    {
        $old = Db::all("SELECT * FROM backups WHERE state = 'ready' ORDER BY id DESC LIMIT 1000 OFFSET ?", [max(1, self::schedule()['keep'])]);
        foreach ([...$old, ...Db::all("SELECT * FROM backups WHERE state = 'failed' AND created_at < NOW() - INTERVAL 30 DAY")] as $backup) {
            self::delete($backup);
        }
    }

    /** A full disk would stop the whole shop, not only the backup. */
    private static function checkSpace(): void
    {
        $free = self::freeSpace();
        $last = Db::value("SELECT size FROM backups WHERE state = 'ready' ORDER BY id DESC LIMIT 1");
        $needed = 100_000_000 + ($last === null ? intdiv(self::databaseSize(), 2) : 2 * $last);
        if ($free !== null && $free < $needed) {
            throw new RuntimeException('There is not enough room on the disk: ' . number_format($needed / 1e6) . ' MB are needed, ' . number_format($free / 1e6) . ' MB are free.');
        }
    }

    /** Never reachable from the web, even if the whole project lies inside a web folder. */
    private static function folder(): string
    {
        $folder = Config::storage('backups');
        if (!is_dir($folder)) {
            mkdir($folder, 0700, true);
        }
        if (!is_file("$folder/.htaccess")) {
            file_put_contents("$folder/.htaccess", "Require all denied\n");
        }
        return $folder;
    }
}
