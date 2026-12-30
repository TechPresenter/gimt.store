<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\Config;
use Gimt\Core\Crypto;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Format;

/**
 * Shows whether the audit log was changed behind the back of the panel. Every entry gets a seal: an HMAC with APP_KEY over
 * the entry and the seal before it, so a changed, removed or added entry breaks the chain from there on. Where the chain
 * ends is also written into a file, because entries cut off at the end would leave no gap.
 *
 * What it cannot see: changes in the first minutes before an entry is sealed, and the work of somebody who can read
 * backend/.env, change the database and change the files of the server.
 */
final class AuditSeal
{
    private const BATCH = 1000;
    /** Entries become visible when their transaction ends, not in the order of their ids. So the newest wait a little. */
    private const WAIT_MINUTES = 10;
    private const COLUMNS = 'a.id, a.user_id, a.action, a.entity, a.entity_id, a.summary, a.data, a.ip, a.created_at';
    private const STATE = 'security:seal';

    /**
     * Seals what is new, in batches and beside the requests that write entries. The first time, all old ones.
     *
     * @return int sealed entries
     */
    public static function run(int $seconds = 5): int
    {
        if (!Security::ready() || !Crypto::isReady() || !Security::lock('audit-seal')) {
            return 0;
        }
        try {
            $last = self::last();
            // On top of a chain that was cut off, new seals would hide the cut.
            if (self::isCutOff()) {
                return 0;
            }
            // Nobody waits for an entry with a date in the future: a single one, put in by hand, would stop the seals for years.
            $young = Db::value('SELECT MIN(id) FROM audit_logs WHERE created_at BETWEEN NOW() - INTERVAL ' . self::WAIT_MINUTES . ' MINUTE AND NOW()') ?? PHP_INT_MAX;
            $sealed = 0;
            $end = microtime(true) + $seconds;
            do {
                $entries = Db::all('SELECT ' . self::COLUMNS . ' FROM audit_logs a WHERE a.id > ? AND a.id < ? ORDER BY a.id LIMIT ' . self::BATCH, [$last['audit_id'] ?? 0, $young]);
                $rows = [];
                foreach ($entries as $entry) {
                    $rows[] = $last = ['audit_id' => $entry['id'], 'seal' => self::seal($entry, $last['seal'] ?? '')];
                }
                if ($rows !== []) {
                    Db::insertMany('audit_seals', $rows);
                    file_put_contents(self::file(), json_encode($last, JSON_THROW_ON_ERROR), LOCK_EX);
                    $sealed += count($rows);
                }
            } while (count($entries) === self::BATCH && microtime(true) < $end);
            return $sealed;
        } finally {
            Security::unlock('audit-seal');
        }
    }

    /**
     * For the page: the result of the last complete reading (the daily check), and the newest entries read now. A long log
     * would take too long to read for every visit.
     *
     * @return array{state: 'intact'|'broken'|'none', entries: int, broken_at: ?string} AuditMeta.seal
     */
    public static function state(): array
    {
        if (!Security::ready()) {
            return ['state' => 'none', 'entries' => 0, 'broken_at' => null];
        }
        $complete = FileCache::get(self::STATE);
        return match ($complete['state'] ?? 'none') {
            'none' => self::verify(),
            'broken' => $complete,
            'intact' => self::read(Db::one('SELECT audit_id, seal FROM audit_seals ORDER BY audit_id DESC LIMIT 1 OFFSET ' . self::BATCH)),
        };
    }

    /** Reads the whole chain. broken_at is the time of the first entry that does not fit. */
    public static function verify(): array
    {
        $result = self::read(null);
        FileCache::set(self::STATE, $result, 2 * 86400);
        return $result;
    }

    /** @param array{audit_id: int, seal: string}|null $from read only what comes after this seal; null = everything */
    private static function read(?array $from): array
    {
        // Everything up to this one: cron may add more while this reads.
        $end = self::last()['audit_id'] ?? 0;
        $count = static fn (int $after): int => Db::value('SELECT COUNT(*) FROM audit_seals WHERE audit_id > ? AND audit_id <= ?', [$after, $end]);
        $entries = $count(0);
        $result = static fn (string $state, ?string $time = null): array => ['state' => $state, 'entries' => $entries, 'broken_at' => Format::iso($time)];
        if (self::isCutOff()) {
            return $result('broken', Db::value('SELECT MAX(a.created_at) FROM audit_logs a JOIN audit_seals s ON s.audit_id = a.id') ?? date('Y-m-d H:i:s'));
        }
        if ($entries === 0 || !Crypto::isReady()) {
            return $result('none');
        }
        [$id, $seal] = [$from['audit_id'] ?? 0, $from['seal'] ?? ''];
        $left = $count($id);
        do {
            $rows = Db::all('SELECT ' . self::COLUMNS . ', s.seal FROM audit_logs a LEFT JOIN audit_seals s ON s.audit_id = a.id WHERE a.id > ? AND a.id <= ? ORDER BY a.id LIMIT ' . self::BATCH, [$id, $end]);
            foreach ($rows as $row) {
                $stored = $row['seal'];
                unset($row['seal']);
                if ($stored === null || !hash_equals(self::seal($row, $seal), $stored)) {
                    return $result('broken', $row['created_at']);
                }
                [$id, $seal] = [$row['id'], $stored];
                $left--;
            }
        } while ($rows !== []);
        // A seal without its entry: the last ones were removed from the log, but not here.
        return $left === 0 ? $result('intact') : $result('broken', $row['created_at'] ?? Db::value('SELECT created_at FROM audit_logs WHERE id = ?', [$id]) ?? date('Y-m-d H:i:s'));
    }

    /** Starts the chain again, after APP_KEY was changed or a break was looked into. Only for the console. */
    public static function restart(): int
    {
        Db::exec('DELETE FROM audit_seals');
        self::forgetEnd();
        FileCache::forget(self::STATE);
        return self::run(600);
    }

    /** The end of the chain as the database has it now, e.g. after a backup was put back. */
    public static function rememberEnd(): void
    {
        $last = self::last();
        $last === null ? self::forgetEnd() : file_put_contents(self::file(), json_encode($last, JSON_THROW_ON_ERROR), LOCK_EX);
        FileCache::forget(self::STATE);
    }

    public static function forgetEnd(): void
    {
        if (is_file(self::file())) {
            unlink(self::file());
        }
    }

    // ── Internals ───────────────────────────────────────────

    private static function seal(array $entry, string $before): string
    {
        static $key = null;
        $key ??= Crypto::derive('audit-seal');
        return hash_hmac('sha256', $before . json_encode(array_values($entry), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR), $key);
    }

    /** @return array{audit_id: int, seal: string}|null */
    private static function last(): ?array
    {
        return Db::one('SELECT audit_id, seal FROM audit_seals ORDER BY audit_id DESC LIMIT 1');
    }

    /** Is the last seal that this server remembers missing in the database? Without the file nothing can be said. */
    private static function isCutOff(): bool
    {
        $end = is_file(self::file()) ? json_decode((string) file_get_contents(self::file()), true) : null;
        return is_array($end) && isset($end['audit_id'], $end['seal'])
            && Db::value('SELECT 1 FROM audit_seals WHERE audit_id = ? AND seal = ?', [$end['audit_id'], $end['seal']]) === null;
    }

    private static function file(): string
    {
        return Config::storage('audit-end-' . Config::str('db.name') . '.json');
    }
}
