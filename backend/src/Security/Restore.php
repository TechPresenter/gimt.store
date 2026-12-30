<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\Logger;
use Gimt\Core\Request;
use Gimt\Support\Audit;
use Gimt\Support\Features;
use Gimt\Support\Integrations;
use Gimt\Support\Permissions;
use Gimt\Support\Search\SearchIndexer;
use Gimt\Support\Settings;
use PDO;
use PDOStatement;
use RuntimeException;
use Throwable;

/**
 * Puts a backup back into the database, in one transaction: until its very last step the shop still has all its data, and
 * whatever fails on the way undoes everything. The shop is closed meanwhile, and nothing can be written that would be lost.
 *
 * Protection is not set back with the data: who may sign in, with which password, second step and rights, stays as it is
 * now, and so do address rules, the audit log, incidents, and the messages that were already sent.
 */
final class Restore
{
    /** Never taken from a backup: they belong to this server or to this moment. */
    private const OWN = ['backups', 'address_rules', 'sign_in_locks', 'rate_limits', 'security_checks'];
    /** Stay as they are when the backup is one of this shop. On a new server they come from the backup. */
    private const KEPT = [
        'audit_logs', 'audit_seals', 'sign_ins', 'security_incidents', 'staff_roles', 'staff_security', 'password_history',
        'email_outbox', 'whatsapp_outbox',
    ];
    /** Keys to an account or a file that were made for one use or one browser. */
    private const EMPTIED = ['sessions', 'sign_in_tickets', 'trusted_devices', 'user_tokens', 'download_tokens'];
    private const ROWS = 100;
    private const BYTES = 262_144;

    /**
     * @param string $path a backup file
     * @param string $name for people, e.g. "the backup of 3 Dec 2026, 02:10"
     * @param array|null $known its row in backups: another backup in place of its file is refused. null = a file that is in no list
     * @throws ApiException conflict with the reason; then nothing was changed
     */
    public static function run(string $path, string $name, ?Request $request, ?array $known = null): void
    {
        Backups::alone(static function () use ($path, $name, $request, $known): void {
            try {
                $file = self::read($path);
                $known === null || Backups::compare($known, $file);
                self::checkFits($file['tables']);
                self::close();
                try {
                    $isSame = self::replace($path, $file, $request?->admin);
                } finally {
                    self::tryReopen();
                }
            } catch (Throwable $e) {
                throw ApiException::conflict('The backup was not put back, and nothing was changed. ' . Backups::reason($e));
            }
            self::flush();
            if (!$isSame) {
                AuditSeal::rememberEnd();
            }
            try {
                SearchIndexer::reindex();
            } catch (Throwable $e) {
                Logger::exception($e); // the data is there; "search:reindex" can be run again
            }
            self::flush();
            Audit::log($request, 'backup.restore', 'backup', null, "Put back $name");
            Incidents::report('restore', '', 'high', 'A backup was put back', ucfirst($name) . ' was put back. Orders and changes made since then are only in the backup that was made just before. '
                . 'Compare the payments of that time with your payment service, and the parcels with your shipping partners. E-mail campaigns that were running are paused.', $request?->admin['id'] ?? null);
        });
    }

    /** Opens the shop again as it was before, also after a crash. Does nothing when no restore has closed it. */
    public static function reopen(): void
    {
        ['switch' => $switch] = Security::options('restore', ['switch' => null]);
        if ($switch === null) {
            return;
        }
        Db::tx(static function () use ($switch): void {
            Db::delete('feature_switches', ['feature_key' => 'shop_open']);
            if (is_array($switch)) {
                Db::insert('feature_switches', ['user_id' => Db::value('SELECT id FROM users WHERE id = ?', [$switch['user_id']])] + $switch);
            }
            Security::saveOptions('restore', ['switch' => null]);
        });
        Settings::flush();
    }

    // ── Internals ───────────────────────────────────────────

    /** By now the data is either back or untouched, whatever happens here. Cron tries again. */
    private static function tryReopen(): void
    {
        try {
            self::reopen();
        } catch (Throwable $e) {
            Logger::exception($e);
        }
    }

    /** Reads the whole file before anything is touched. @return array{tables: array, rows: array, sha256: string, newest: ?array} newest = its last audit entry */
    private static function read(string $path): array
    {
        $rows = Backups::contents($path);
        $newest = null;
        foreach ($rows as $table => $row) {
            if ($table === 'audit_logs' && ($newest === null || $row[0] > $newest[0])) {
                $newest = $row;
            }
        }
        $file = $rows->getReturn();
        return $file + ['newest' => $newest === null ? null : array_combine(array_keys($file['tables']['audit_logs']), $newest)];
    }

    /** Rows fit only into the tables they came from. */
    private static function checkFits(array $tables): void
    {
        $present = Backups::structure(Db::pdo());
        $different = array_filter(array_unique([...array_keys($tables), ...array_keys($present)]), static fn (string $table): bool => ($tables[$table] ?? null) != ($present[$table] ?? null));
        if ($different !== []) {
            $names = implode(', ', array_slice($different, 0, 3)) . (count($different) > 3 ? ' and ' . count($different) - 3 . ' more' : '');
            throw new RuntimeException("It was made with another version of the shop, whose tables are different ($names). It fits only the version it was made with.");
        }
        if (Db::value("SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' AND engine <> 'InnoDB' LIMIT 1") !== null
            || Db::value('SELECT 1 FROM information_schema.triggers WHERE trigger_schema = DATABASE() LIMIT 1') !== null) {
            throw new RuntimeException('This database has tables that are not InnoDB, or triggers. With them it cannot be done safely.');
        }
    }

    /** Remembers the switch first, so that a crash never leaves the shop closed. */
    private static function close(): void
    {
        self::reopen();
        Security::saveOptions('restore', ['switch' => Db::one("SELECT * FROM feature_switches WHERE feature_key = 'shop_open'") ?? true]);
        Db::exec("INSERT INTO feature_switches (feature_key, is_on) VALUES ('shop_open', 0) ON DUPLICATE KEY UPDATE is_on = 0");
        Settings::flush();
    }

    /** @return bool is it a backup of this very shop, and not of another server? */
    private static function replace(string $path, array $file, ?array $admin): bool
    {
        // REPEATABLE READ also locks the gaps: nobody can add a row to a table that was emptied here.
        $db = Db::connect(Config::str('db.name'));
        $db->exec('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
        $db->exec("SET SESSION foreign_key_checks = 0, wait_timeout = 28800, sql_mode = CONCAT(@@sql_mode, ',NO_AUTO_VALUE_ON_ZERO')");
        $db->beginTransaction();
        try {
            $isSame = self::isSame($file);
            $kept = [...self::OWN, ...($isSame ? self::KEPT : [])];
            $staff = self::query($db, "SELECT * FROM users WHERE role <> 'customer' FOR UPDATE")->fetchAll();
            $counters = self::query($db, 'SELECT * FROM counters FOR UPDATE')->fetchAll();
            foreach (array_diff(array_keys($file['tables']), $kept) as $table) {
                self::query($db, 'DELETE FROM ' . Backups::quoted($table) . match ($table) {
                    'sessions' => ' WHERE id <> ' . (int) ($admin['session_id'] ?? 0),
                    'settings' => " WHERE setting_key NOT LIKE 'security\\_%'",
                    default => '',
                });
            }
            // From here on others wait, but this copy still sees everything: a change made in the last second is in it.
            Backups::make('restore');
            if (self::load($db, $path, $file['tables'], [...$kept, ...self::EMPTIED]) !== $file['sha256']) {
                throw new RuntimeException('The file of the backup changed while it was read.');
            }
            foreach ($counters as $counter) {
                self::query($db, 'INSERT INTO counters (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = GREATEST(value, VALUES(value))', [$counter['name'], $counter['value']]);
            }
            if ($isSame) {
                self::keepStaff($db, $staff);
            } else {
                // They may have been sent long ago. "mail:retry" sends them all the same.
                self::query($db, "UPDATE email_outbox SET status = 'failed', error = 'Was waiting when the backup was made' WHERE status = 'queued'");
                self::query($db, "UPDATE whatsapp_outbox SET status = 'failed', reason = 'Was waiting when the backup was made' WHERE status = 'queued'");
            }
            self::query($db, "UPDATE email_campaigns SET status = 'paused' WHERE status IN ('scheduled', 'sending')");
            self::query($db, "DELETE s FROM sessions s LEFT JOIN users u ON u.id = s.user_id AND u.email = ? AND u.role = ? AND u.status = 'active' WHERE u.id IS NULL", [$admin['email'] ?? '', Permissions::OWNER]);
            self::mendReferences($db, $kept);
            $db->commit();
            return $isSame;
        } catch (Throwable $e) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
            throw $e;
        }
    }

    private static function isSame(array $file): bool
    {
        return Db::value('SELECT 1 FROM backups WHERE sha256 = ?', [$file['sha256']]) !== null
            || ($file['newest'] !== null && Db::value('SELECT 1 FROM audit_logs WHERE id = ? AND action = ? AND created_at = ?', [$file['newest']['id'], $file['newest']['action'], $file['newest']['created_at']]) !== null);
    }

    /** Fills the tables, a portion per statement. @return string SHA-256 of what was read */
    private static function load(PDO $db, string $path, array $tables, array $except): string
    {
        $rows = Backups::contents($path);
        $portion = [];
        $bytes = 0;
        $current = null;
        $full = null;
        $write = static function () use ($db, $tables, &$portion, &$bytes, &$current, &$full): void {
            if ($portion !== []) {
                // Most portions of a table are full ones, so their statement is prepared only once.
                $statement = count($portion) === self::ROWS
                    ? $full ??= $db->prepare(self::insertInto($current, $tables[$current], self::ROWS))
                    : $db->prepare(self::insertInto($current, $tables[$current], count($portion)));
                self::bind($statement, array_merge(...$portion))->execute();
                [$portion, $bytes] = [[], 0];
            }
        };
        foreach ($rows as $table => $row) {
            if ($table !== $current) {
                $write();
                [$current, $full] = [$table, null];
                $isSkipped = in_array($table, $except, true);
                $binary = array_keys(array_filter(array_values($tables[$table]), Backups::isBinary(...)));
                $key = $table === 'settings' ? array_search('setting_key', array_keys($tables[$table]), true) : null;
            }
            if ($isSkipped || ($key !== null && str_starts_with($row[$key], 'security_'))) {
                continue;
            }
            foreach ($binary as $index) {
                $row[$index] = $row[$index] === null ? null : base64_decode($row[$index], true);
            }
            $portion[] = $row;
            $bytes += array_sum(array_map(static fn (mixed $value): int => is_string($value) ? strlen($value) : 8, $row));
            if (count($portion) === self::ROWS || $bytes >= self::BYTES) {
                $write();
            }
        }
        $write();
        return $rows->getReturn()['sha256'];
    }

    private static function insertInto(string $table, array $columns, int $rows): string
    {
        $row = '(' . Db::in($columns) . ')';
        return 'INSERT INTO ' . Backups::quoted($table) . ' (' . implode(', ', array_map(Backups::quoted(...), array_keys($columns))) . ') VALUES ' . implode(', ', array_fill(0, $rows, $row));
    }

    /** Accounts of staff stay as they are now. Who is none any more does not become one again. */
    private static function keepStaff(PDO $db, array $staff): void
    {
        $ids = array_column($staff, 'id');
        self::query($db, "UPDATE users SET role = 'customer', updated_at = updated_at WHERE role <> 'customer' AND id NOT IN (" . implode(', ', [0, ...$ids]) . ')');
        foreach ($staff as $person) {
            $isTaken = self::query($db, 'SELECT 1 FROM users WHERE email = ? AND id <> ?', [$person['email'], $person['id']])->fetchColumn() !== false;
            if (self::query($db, 'SELECT 1 FROM users WHERE id = ?', [$person['id']])->fetchColumn() !== false) {
                self::query($db, 'UPDATE users SET email = IF(?, email, ?), password_hash = ?, role = ?, status = ?, updated_at = updated_at WHERE id = ?', [
                    (int) $isTaken, $person['email'], $person['password_hash'], $person['role'], $person['status'], $person['id'],
                ]);
            } elseif (!$isTaken) {
                self::bind($db->prepare(self::insertInto('users', $person, 1)), array_values($person))->execute();
            }
        }
    }

    /** Tables that were kept may point to rows that are gone now. */
    private static function mendReferences(PDO $db, array $kept): void
    {
        $references = self::query($db, "SELECT k.table_name AS tab, k.column_name AS col, k.referenced_table_name AS target, k.referenced_column_name AS target_col, c.is_nullable AS is_null
            FROM information_schema.key_column_usage k JOIN information_schema.columns c ON c.table_schema = k.table_schema AND c.table_name = k.table_name AND c.column_name = k.column_name
            WHERE k.table_schema = DATABASE() AND k.referenced_table_name IS NOT NULL")->fetchAll();
        foreach ($references as $reference) {
            if (!in_array($reference['tab'], $kept, true)) {
                continue;
            }
            [$table, $column, $target, $targetColumn] = array_map(Backups::quoted(...), [$reference['tab'], $reference['col'], $reference['target'], $reference['target_col']]);
            $join = "$table t LEFT JOIN $target r ON r.$targetColumn = t.$column";
            $gone = "t.$column IS NOT NULL AND r.$targetColumn IS NULL";
            self::query($db, $reference['is_null'] === 'YES' ? "UPDATE $join SET t.$column = NULL WHERE $gone" : "DELETE t FROM $join WHERE $gone");
        }
    }

    private static function flush(): void
    {
        FileCache::flush();
        Settings::flush();
        Integrations::flush();
        Features::flush();
        Permissions::flush();
        Security::flush();
    }

    private static function query(PDO $db, string $sql, array $params = []): PDOStatement
    {
        $statement = self::bind($db->prepare($sql), $params);
        $statement->execute();
        return $statement;
    }

    private static function bind(PDOStatement $statement, array $values): PDOStatement
    {
        foreach (array_values($values) as $index => $value) {
            $statement->bindValue($index + 1, is_float($value) ? json_encode($value) : $value, match (true) {
                $value === null => PDO::PARAM_NULL,
                is_int($value) => PDO::PARAM_INT,
                default => PDO::PARAM_STR,
            });
        }
        return $statement;
    }
}
