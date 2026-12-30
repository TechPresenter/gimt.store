<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\Db;
use Gimt\Core\RateLimiter;

/** Accounts that are closed for one network, or for a moment for all networks that their owner has never used. */
final class Locks
{
    private const EVERYWHERE = '';

    /** Closes the account for the network of this address; null = for every network its owner does not use. */
    public static function add(string $email, ?string $ip, int $seconds): void
    {
        Db::exec(
            'INSERT INTO sign_in_locks (email, network, ip, until) VALUES (?, ?, ?, NOW() + INTERVAL ? SECOND)
             ON DUPLICATE KEY UPDATE created_at = IF(until < NOW(), NOW(), created_at), until = GREATEST(until, VALUES(until)), ip = VALUES(ip)',
            [$email, $ip === null ? self::EVERYWHERE : RateLimiter::network($ip), $ip, $seconds],
        );
    }

    /** Seconds until the account is open again for the network of this address; null = for networks its owner does not use. 0 = it is open. */
    public static function secondsLeft(string $email, ?string $ip): int
    {
        return (int) Db::value(
            'SELECT TIMESTAMPDIFF(SECOND, NOW(), until) FROM sign_in_locks WHERE email = ? AND network = ? AND until > NOW()',
            [$email, $ip === null ? self::EVERYWHERE : RateLimiter::network($ip)],
        );
    }

    /** Opens an account again for everybody, e.g. because it has a new password. */
    public static function lift(string $email): void
    {
        Db::delete('sign_in_locks', ['email' => $email]);
    }
}
