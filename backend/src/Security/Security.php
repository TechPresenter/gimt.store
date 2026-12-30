<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\ApiException;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;
use Gimt\Support\Integrations;
use Throwable;

/** What all parts of the module share. Both halves use it: signing in (routes/security.php) and the centre (routes/security-center.php). */
final class Security
{
    /** database/modules/security.sql */
    private const TABLES = [
        'staff_security', 'password_history', 'sign_in_tickets', 'trusted_devices', 'sign_ins', 'sign_in_locks',
        'address_rules', 'security_incidents', 'security_checks', 'backups', 'staff_roles', 'audit_seals',
    ];
    private const PREFIX = 'security_';

    private static ?bool $ready = null;

    /** Are the tables there? Until "migrate" has made them, the shop works with the protection it had before. */
    public static function ready(): bool
    {
        return self::$ready ??= FileCache::remember('security:ready', 300, static fn (): bool => Db::value(
            'SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN (' . Db::in(self::TABLES) . ')',
            self::TABLES,
        ) === count(self::TABLES));
    }

    /** After a change of the tables, and in tests. */
    public static function flush(): void
    {
        self::$ready = null;
        FileCache::flush('security');
    }

    /** Middleware of the routes that work with the tables. */
    public static function need(Request $request, callable $next): Response
    {
        return self::ready() ? $next($request) : throw ApiException::conflict('The database is not up to date yet. Run "php bin/console.php migrate" on the server; nothing is lost.');
    }

    /**
     * For steps that a stranger at an open computer must not be able to do: body field "password" is the password of
     * whoever is signed in. A wrong one is a 422 on that field.
     */
    public static function confirm(Request $request): void
    {
        ['password' => $password] = $request->validate(['password' => 'required|raw|max:128']);
        $id = (string) $request->admin['id'];
        RateLimiter::hit('security-confirm', $id, 8, 900);
        if (!password_verify($password, (string) Db::value('SELECT password_hash FROM users WHERE id = ?', [$request->admin['id']]))) {
            throw ApiException::validation(['password' => 'This is not your password.']);
        }
        RateLimiter::clear('security-confirm', $id);
    }

    /** Can this server send real e-mail? With MAIL_DRIVER=log they only become files. */
    public static function mailReady(): bool
    {
        ['driver' => $driver, 'host' => $host] = Integrations::mailer();
        return $driver === 'mail' || ($driver === 'smtp' && $host !== '');
    }

    /**
     * A lock for work that must not run twice at once, whatever process does it. False = somebody else has it. The
     * database gives it back by itself when a process dies.
     */
    public static function lock(string $work, int $waitSeconds = 0): bool
    {
        if (Db::value('SELECT GET_LOCK(?, ?)', [self::lockName($work), $waitSeconds]) !== 1) {
            return false;
        }
        if (PHP_SAPI !== 'cli') {
            // A request that is broken off leaves its process, and maybe its connection, to the next one: see Db::pdo().
            register_shutdown_function(static function () use ($work): void {
                try {
                    self::unlock($work);
                } catch (Throwable) {
                    // The connection is gone, and the lock with it.
                }
            });
        }
        return true;
    }

    public static function unlock(string $work): void
    {
        Db::value('SELECT RELEASE_LOCK(?)', [self::lockName($work)]);
    }

    public static function isLocked(string $work): bool
    {
        return Db::value('SELECT IS_FREE_LOCK(?)', [self::lockName($work)]) === 0;
    }

    /** Named locks belong to the whole database server, so the name of the database is part of it. */
    private static function lockName(string $work): string
    {
        return "gimt-$work-" . substr(hash('sha256', Config::str('db.name')), 0, 16);
    }

    // ── Options ─────────────────────────────────────────────

    /**
     * Options of this module: rows "security_<name>" of the settings table. Restoring a backup leaves them alone.
     *
     * @param bool $isFresh past the cache, for a transaction that has to see its own change
     */
    public static function options(string $name, array $defaults, bool $isFresh = false): array
    {
        $read = static fn (): array => Db::pairs("SELECT setting_key, value FROM settings WHERE setting_key LIKE 'security\\_%'");
        // A short time: a reader that is overtaken by a change may put the old values into the cache once more.
        $all = $isFresh ? $read() : FileCache::remember('security:options', 60, $read);
        return array_intersect_key(Format::json($all[self::PREFIX . $name] ?? null), $defaults) + $defaults;
    }

    public static function saveOptions(string $name, array $values): void
    {
        Db::exec('INSERT INTO settings (setting_key, value, is_public) VALUES (?, ?, 0) ON DUPLICATE KEY UPDATE value = VALUES(value)', [self::PREFIX . $name, $values]);
        FileCache::forget('security:options');
        Db::afterCommit(static fn () => FileCache::forget('security:options'));
    }
}
