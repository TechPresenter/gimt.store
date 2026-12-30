<?php
declare(strict_types=1);

namespace Gimt\Console;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Security\Backups;
use PDO;
use RuntimeException;
use Throwable;

/**
 * The database as one .sql file, for the first import on another server with phpMyAdmin or the mariadb program. It holds no
 * name of a database, user or account, needs no special rights and deletes nothing: into a database that is in use it
 * stops at the first table. To move a shop with everything it has written down, there are backups.
 */
final class SqlExport
{
    /** Of these only the empty table: they belong to the old server, to one browser or to one moment. */
    public const EMPTY = [
        // keys, limits and rules
        'sessions', 'user_tokens', 'download_tokens', 'sign_in_tickets', 'trusted_devices', 'rate_limits', 'sign_in_locks', 'address_rules',
        // what was written down
        'audit_logs', 'audit_seals', 'sign_ins', 'security_incidents', 'security_checks', 'backups', 'notifications', 'indexnow_log',
        'payment_webhooks', 'whatsapp_webhooks', 'clarity_calls', 'popup_stats', 'visit_sessions', 'visit_views', 'visit_events', 'visit_clicks', 'visit_days',
        'seo_misses', 'seo_audits', 'seo_audit_pages', 'seo_audit_issues', 'seo_audit_images', 'seo_speed_tests',
        // what waits to be sent
        'email_outbox', 'whatsapp_outbox', 'email_flow_runs', 'email_flow_log', 'email_signals',
    ];
    /** Folders with these names are usually open to everybody. */
    private const WEB_FOLDERS = ['public', 'public_html', 'htdocs', 'www', 'wwwroot', 'html'];
    /** Import tools take a statement as a whole into memory. */
    private const ROWS = 500;
    private const BYTES = 262_144;

    /** @return array{tables: int, rows: int, size: int} rows of the tables that are not left empty */
    public static function write(string $path): array
    {
        self::checkPlace($path);
        $file = @fopen($path, 'xb') ?: throw new RuntimeException("Cannot create $path. A file that is there already is not overwritten.");
        try {
            chmod($path, 0600); // names, addresses and password hashes of customers
            $connection = Backups::snapshot();
            $structure = self::inOrder(Backups::structure($connection));
            $put = static function (string $sql) use ($file): void {
                if (fwrite($file, $sql) !== strlen($sql)) {
                    throw new RuntimeException('The file could not be written. Is the disk full?');
                }
            };
            $put("-- GIMT.Store, for an empty database. MariaDB 10.6 or later.\nSET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;\nSET time_zone = '+05:30';\nSET sql_mode = 'NO_AUTO_VALUE_ON_ZERO';\nSET foreign_key_checks = 0;\n");
            $total = 0;
            foreach ($structure as $table => $columns) {
                $put("\n" . $connection->query('SHOW CREATE TABLE ' . Backups::quoted($table))->fetch()['Create Table'] . ";\n");
            }
            foreach (array_diff_key($structure, array_flip(self::EMPTY)) as $table => $columns) {
                $total += self::rows($connection, $table, $columns, $put);
            }
            $put("\n-- Nothing is sent before somebody has looked at it.\nUPDATE email_campaigns SET status = 'paused' WHERE status IN ('scheduled', 'sending');\nSET foreign_key_checks = 1;\n");
            fclose($file);
            return ['tables' => count($structure), 'rows' => $total, 'size' => (int) filesize($path)];
        } catch (Throwable $e) {
            is_resource($file) && fclose($file);
            unlink($path);
            throw $e;
        }
    }

    /** @return int how many */
    private static function rows(PDO $connection, string $table, array $columns, callable $put): int
    {
        $binary = array_map(Backups::isBinary(...), array_values($columns));
        $head = 'INSERT INTO ' . Backups::quoted($table) . ' (' . implode(', ', array_map(Backups::quoted(...), array_keys($columns))) . ") VALUES\n";
        $value = static fn (mixed $value, int $index): string => match (true) {
            $value === null => 'NULL',
            $binary[$index] => "X'" . bin2hex(base64_decode($value)) . "'",
            is_int($value) => (string) $value,
            is_float($value) => json_encode($value, JSON_THROW_ON_ERROR),
            default => $connection->quote($value),
        };
        $count = 0;
        $rows = [];
        $bytes = 0;
        foreach (Backups::rows($connection, $table, $columns) as $row) {
            $rows[] = $line = '(' . implode(', ', array_map($value, $row, array_keys($row))) . ')';
            $bytes += strlen($line);
            $count++;
            if (count($rows) === self::ROWS || $bytes >= self::BYTES) {
                $put($head . implode(",\n", $rows) . ";\n");
                [$rows, $bytes] = [[], 0];
            }
        }
        if ($rows !== []) {
            $put($head . implode(",\n", $rows) . ";\n");
        }
        return $count;
    }

    /**
     * Tables after those they point to. An import tool that goes on with a new connection after a pause has forgotten that
     * foreign keys are not to be checked.
     */
    private static function inOrder(array $structure): array
    {
        $needs = [];
        foreach (Db::all('SELECT DISTINCT table_name AS tab, referenced_table_name AS target FROM information_schema.key_column_usage WHERE table_schema = DATABASE() AND referenced_table_name IS NOT NULL AND referenced_table_name <> table_name') as $key) {
            $needs[$key['tab']][] = $key['target'];
        }
        $sorted = [];
        $visit = static function (string $table) use (&$visit, &$sorted, &$needs, $structure): void {
            if (!isset($sorted[$table])) {
                [$first, $needs[$table]] = [$needs[$table] ?? [], []]; // two tables that point to each other do not go round for ever
                array_map($visit, $first);
                $sorted[$table] = $structure[$table];
            }
        };
        array_map($visit, array_keys($structure));
        return $sorted;
    }

    private static function checkPlace(string $path): void
    {
        $folder = realpath(dirname($path));
        if ($folder === false) {
            throw new RuntimeException('The folder of the file does not exist: ' . dirname($path));
        }
        $slashes = static fn (string $path): string => strtolower(strtr($path, '\\', '/')) . '/';
        $isPublic = array_intersect(explode('/', $slashes($folder)), self::WEB_FOLDERS) !== [];
        foreach ([Config::str('paths.public'), Config::media()] as $open) {
            $isPublic = $isPublic || str_starts_with($slashes($folder), $slashes(realpath($open) ?: $open));
        }
        if ($isPublic) {
            throw new RuntimeException('This folder can be open to everybody on the internet, and the file holds the data of all customers. Choose another one.');
        }
    }
}
