<?php
declare(strict_types=1);

namespace Gimt\Core;

use Closure;
use DateTimeInterface;
use InvalidArgumentException;
use PDO;
use PDOException;
use PDOStatement;
use Throwable;

/**
 * One PDO connection with small helpers. Call them statically (Db::all(...)) or on the handle
 * passed to transactions and seeders ($db->all(...)); both reach the same connection.
 */
final class Db
{
    private const DUPLICATE_KEY = 1062;
    private const RETRYABLE = [1205, 1213]; // lock wait timeout, deadlock
    /** Too many connections: of the server, of this user. */
    private const FULL = [1040, 1203];
    private const CONNECT_TRIES = 8;

    private static ?PDO $pdo = null;
    private static ?self $instance = null;
    private static int $depth = 0;
    /** @var list<callable> */
    private static array $afterCommit = [];
    /** @var list<callable> */
    private static array $whenOver = [];
    private static ?Closure $watcher = null;

    private function __construct()
    {
    }

    public static function instance(): self
    {
        return self::$instance ??= new self();
    }

    public static function pdo(): PDO
    {
        // Shared hostings allow only some 20 new connections a second. There each PHP process keeps its own for the next request.
        return self::$pdo ??= self::connect(Config::str('db.name'), PHP_SAPI !== 'cli' && Config::str('app.shared_hosting') === '1');
    }

    /**
     * Opens a separate connection; an empty name connects without choosing a database. A kept one is not separate: it is
     * the same for the whole process, and only what is set below starts anew with each request.
     */
    public static function connect(string $database, bool $isKept = false): PDO
    {
        $dsn = sprintf('mysql:host=%s;port=%d;charset=utf8mb4', Config::str('db.host'), Config::int('db.port'));
        $pdo = self::open($dsn . ($database === '' ? '' : ";dbname=$database"), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_STRINGIFY_FETCHES => false,
            PDO::ATTR_PERSISTENT => $isKept,
        ]);
        // Hosts may hang up after a few quiet seconds, but a job can wait minutes for another website. The comment is
        // read by MariaDB 11.6.2 and later only: there a statement that locks a row somebody has just changed would fail
        // (error 1020) instead of going on with the row as it is now.
        $pdo->exec("SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci, time_zone = '+05:30',
            SESSION sql_mode = 'STRICT_ALL_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION',
            SESSION wait_timeout = GREATEST(@@GLOBAL.wait_timeout, 1800)
            /*M!110602 , SESSION innodb_snapshot_isolation = OFF */");
        // READ COMMITTED: reads made after a row lock see what the previous lock holder committed.
        $pdo->exec('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');
        return $pdo;
    }

    /** Waits a moment and tries again while the host refuses new connections, about two seconds in all. */
    private static function open(string $dsn, array $options): PDO
    {
        for ($try = 1; ; $try++) {
            try {
                return new PDO($dsn, Config::str('db.user'), Config::str('db.pass'), $options);
            } catch (PDOException $e) {
                $isFull = in_array($e->getCode(), self::FULL, true) || str_contains($e->getMessage(), 'Operation not permitted');
                if (!$isFull || $try === self::CONNECT_TRIES) {
                    throw $e;
                }
                usleep(random_int(50_000, 150_000) * min($try, 4));
            }
        }
    }

    /** @return list<array<string, mixed>> */
    public static function all(string $sql, array $params = []): array
    {
        return self::run($sql, $params)->fetchAll();
    }

    /** @return array<string, mixed>|null */
    public static function one(string $sql, array $params = []): ?array
    {
        return self::run($sql, $params)->fetch() ?: null;
    }

    /** First column of the first row, or null. */
    public static function value(string $sql, array $params = []): mixed
    {
        $value = self::run($sql, $params)->fetchColumn();
        return $value === false ? null : $value;
    }

    /** First column of every row. */
    public static function column(string $sql, array $params = []): array
    {
        return self::run($sql, $params)->fetchAll(PDO::FETCH_COLUMN);
    }

    /** First column => second column. */
    public static function pairs(string $sql, array $params = []): array
    {
        return self::run($sql, $params)->fetchAll(PDO::FETCH_KEY_PAIR);
    }

    /** Rows one at a time, for exports. */
    public static function each(string $sql, array $params = []): \Generator
    {
        $statement = self::run($sql, $params);
        while ($row = $statement->fetch()) {
            yield $row;
        }
    }

    /** Runs a write and returns the number of affected rows. */
    public static function exec(string $sql, array $params = []): int
    {
        return self::run($sql, $params)->rowCount();
    }

    /** Inserts one row and returns its auto-increment id (0 when the table has none). */
    public static function insert(string $table, array $data): int
    {
        self::insertMany($table, [$data]);
        $id = (int) self::pdo()->lastInsertId();
        self::announce($table, $id, true);
        return $id;
    }

    /** Inserts rows that all have the same keys, 200 per statement. */
    public static function insertMany(string $table, array $rows): void
    {
        foreach (array_chunk($rows, 200) as $chunk) {
            $columns = array_keys($chunk[0]);
            $tuple = '(' . self::in($columns) . ')';
            $params = [];
            foreach ($chunk as $row) {
                foreach ($columns as $column) {
                    $params[] = $row[$column];
                }
            }
            self::run(sprintf(
                'INSERT INTO %s (%s) VALUES %s',
                self::id($table),
                implode(', ', array_map(self::id(...), $columns)),
                implode(', ', array_fill(0, count($chunk), $tuple)),
            ), $params);
        }
    }

    /** update('products', ['price' => '99.00'], ['id' => 5]) */
    public static function update(string $table, array $data, array $where): int
    {
        if ($data === []) {
            return 0;
        }
        self::announce($table, $where['id'] ?? null, false);
        $set = implode(', ', array_map(static fn (string $c): string => self::id($c) . ' = ?', array_keys($data)));
        [$condition, $params] = self::where($where);
        return self::exec('UPDATE ' . self::id($table) . " SET $set WHERE $condition", [...array_values($data), ...$params]);
    }

    public static function delete(string $table, array $where): int
    {
        [$condition, $params] = self::where($where);
        self::announce($table, $where['id'] ?? null, false);
        return self::exec('DELETE FROM ' . self::id($table) . " WHERE $condition", $params);
    }

    /** Placeholders for an IN list. An empty list gives NULL, which matches nothing. */
    public static function in(array $values): string
    {
        return $values === [] ? 'NULL' : implode(', ', array_fill(0, count($values), '?'));
    }

    /**
     * Runs $fn in a transaction and returns its result. Nested calls become savepoints.
     * A deadlock or lock timeout restarts the outermost $fn once, so keep side effects
     * such as HTTP calls out of it.
     */
    public static function tx(callable $fn): mixed
    {
        if (self::$depth > 0) {
            return self::savepoint($fn);
        }
        for ($attempt = 1; ; $attempt++) {
            self::pdo()->beginTransaction();
            self::$depth = 1;
            try {
                $result = $fn(self::instance());
                self::pdo()->commit();
                self::$depth = 0;
                break;
            } catch (Throwable $e) {
                self::$depth = 0;
                self::$afterCommit = [];
                if (self::pdo()->inTransaction()) {
                    self::pdo()->rollBack();
                }
                [$callbacks, self::$whenOver] = [self::$whenOver, []];
                if ($attempt > 1 || !in_array(self::errorCode($e), self::RETRYABLE, true)) {
                    array_map(static fn (callable $callback): mixed => $callback(), $callbacks);
                    throw $e;
                }
                usleep(random_int(20_000, 80_000));
            }
        }
        [$callbacks, self::$whenOver, self::$afterCommit] = [[...self::$whenOver, ...self::$afterCommit], [], []];
        foreach ($callbacks as $callback) {
            $callback();
        }
        return $result;
    }

    /** Runs $fn once the current transaction is committed, or now when there is none. For cache flushes. */
    public static function afterCommit(callable $fn): void
    {
        if (self::$depth === 0) {
            $fn();
            return;
        }
        self::$afterCommit[] = $fn;
    }

    /**
     * Runs $fn once the current transaction is over, committed or rolled back, or now when there is none. For what must
     * be written down even though the request failed. $fn must not throw.
     */
    public static function whenOver(callable $fn): void
    {
        if (self::$depth === 0) {
            $fn();
            return;
        }
        self::$whenOver[] = $fn;
    }

    /**
     * $watcher(table, id, is new) hears of every insert(), and of every update() and delete() of one id before it
     * happens. null = nobody listens. Audit keeps the old values this way.
     */
    public static function watch(?Closure $watcher): void
    {
        self::$watcher = $watcher;
    }

    /** True when the exception is a unique-key violation. */
    public static function isDuplicate(Throwable $e): bool
    {
        return self::errorCode($e) === self::DUPLICATE_KEY;
    }

    private static function announce(string $table, mixed $id, bool $isNew): void
    {
        if (self::$watcher !== null && is_int($id) && $id > 0) {
            (self::$watcher)($table, $id, $isNew);
        }
    }

    private static function savepoint(callable $fn): mixed
    {
        $name = 'sp' . self::$depth++;
        $waiting = count(self::$afterCommit);
        self::pdo()->exec("SAVEPOINT $name");
        try {
            return $fn(self::instance());
        } catch (Throwable $e) {
            // What was undone here must not be announced when the outer transaction commits.
            array_splice(self::$afterCommit, $waiting);
            // A deadlock has already rolled the whole transaction back, savepoints included.
            if (!in_array(self::errorCode($e), self::RETRYABLE, true)) {
                self::pdo()->exec("ROLLBACK TO SAVEPOINT $name");
            }
            throw $e;
        } finally {
            self::$depth--;
        }
    }

    private static function errorCode(Throwable $e): int
    {
        return $e instanceof PDOException ? (int) ($e->errorInfo[1] ?? 0) : 0;
    }

    private static function run(string $sql, array $params): PDOStatement
    {
        $statement = self::pdo()->prepare($sql);
        $position = 0;
        foreach ($params as $key => $value) {
            $value = match (true) {
                $value instanceof DateTimeInterface => $value->format('Y-m-d H:i:s'),
                is_array($value) => json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR),
                is_bool($value) => (int) $value,
                is_float($value) => (string) $value,
                default => $value,
            };
            $type = match (true) {
                $value === null => PDO::PARAM_NULL,
                is_int($value) => PDO::PARAM_INT,
                default => PDO::PARAM_STR,
            };
            $statement->bindValue(is_int($key) ? ++$position : $key, $value, $type);
        }
        $statement->execute();
        return $statement;
    }

    /** @return array{string, list<mixed>} */
    private static function where(array $where): array
    {
        if ($where === []) {
            throw new InvalidArgumentException('Refusing to write without a WHERE condition');
        }
        $parts = $params = [];
        foreach ($where as $column => $value) {
            if (is_array($value)) {
                $parts[] = self::id($column) . ' IN (' . self::in($value) . ')';
                array_push($params, ...array_values($value));
            } elseif ($value === null) {
                $parts[] = self::id($column) . ' IS NULL';
            } else {
                $parts[] = self::id($column) . ' = ?';
                $params[] = $value;
            }
        }
        return [implode(' AND ', $parts), $params];
    }

    private static function id(string $identifier): string
    {
        if (!preg_match('/^\w+$/', $identifier)) {
            throw new InvalidArgumentException("Invalid SQL identifier: $identifier");
        }
        return "`$identifier`";
    }
}
