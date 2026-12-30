<?php
declare(strict_types=1);

namespace Gimt\Console;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Security\AuditSeal;
use RuntimeException;

/** Creates the tables of database/schema.sql and database/modules/*.sql. */
final class Migrator
{
    /**
     * run() when the SQL files have changed since the last time, so that an update of the shop needs no command.
     *
     * @return list<string> the tables created
     */
    public static function runAfterUpdate(): array
    {
        return @file_get_contents(self::mark()) === self::fingerprint() ? [] : self::run();
    }

    /**
     * Creates missing tables and leaves existing ones alone. $fresh drops everything first.
     *
     * @return list<string> the tables created
     */
    public static function run(bool $fresh = false): array
    {
        $pdo = Db::pdo();
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
        if ($fresh) {
            foreach (Db::column("SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'") as $table) {
                $pdo->exec("DROP TABLE `$table`");
            }
        }
        $existing = Db::column('SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()');
        $created = [];
        $fingerprint = self::fingerprint();
        try {
            foreach (self::statements(implode("\n", array_map('file_get_contents', self::files()))) as $statement) {
                if (preg_match('/^CREATE TABLE `?(\w+)`?/i', $statement, $m) && !in_array($m[1], $existing, true)) {
                    $pdo->exec($statement);
                    $created[] = $m[1];
                }
            }
        } finally {
            $pdo->exec('SET FOREIGN_KEY_CHECKS = 1'); // cron goes on with this connection
        }
        file_put_contents(self::mark(), $fingerprint);
        FileCache::flush();
        if ($fresh) {
            AuditSeal::forgetEnd();
        }
        return $created;
    }

    /** @return list<string> */
    private static function files(): array
    {
        return [Config::root('database/schema.sql'), ...glob(Config::root('database/modules/*.sql'))];
    }

    private static function fingerprint(): string
    {
        return hash('sha256', implode("\n", array_map('file_get_contents', self::files())));
    }

    /** Remembers which SQL files the tables were made from. Not in the cache, which may be emptied at any time. */
    private static function mark(): string
    {
        return Config::storage('schema-' . Config::str('db.name') . '.txt');
    }

    /**
     * Splits a dump at semicolons that are not inside quotes or comments.
     *
     * @return list<string>
     * @throws RuntimeException when the last one has no end: a table made from half a file would stay wrong for good
     */
    private static function statements(string $sql): array
    {
        $tokens = '/\'(?:[^\'\\\\]|\\\\.|\'\')*\'|"(?:[^"\\\\]|\\\\.)*"|`[^`]*`|--[^\n]*|\/\*.*?\*\/|;|[^\'"`;\-\/]+|./s';
        preg_match_all($tokens, $sql, $matches);
        $statements = [''];
        foreach ($matches[0] as $token) {
            if ($token === ';') {
                $statements[] = '';
            } elseif (!preg_match('/^(--|\/\*)/', $token)) {
                $statements[array_key_last($statements)] .= $token;
            }
        }
        if (trim(array_pop($statements)) !== '') {
            throw new RuntimeException('A file in backend/database is not complete. Is the upload still running?');
        }
        return array_values(array_filter(array_map('trim', $statements), 'strlen'));
    }
}
