<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\Db;
use Gimt\Support\Permissions;

/** In an emergency only Super Admins get into the panel. The shop stays open. */
final class Lockdown
{
    private const NONE = ['since' => null, 'by' => null];

    /** @return array{since: ?string, by: ?string} "since" as in the database; null = there is none */
    public static function state(bool $isFresh = false): array
    {
        return Security::options('lockdown', self::NONE, $isFresh);
    }

    public static function admits(string $role, bool $isFresh = false): bool
    {
        return $role === Permissions::OWNER || self::state($isFresh)['since'] === null;
    }

    /** @param string $by name of whoever starts it */
    public static function start(string $by): void
    {
        Security::saveOptions('lockdown', ['since' => date('Y-m-d H:i:s'), 'by' => $by]);
        $others = 'user_id IN (SELECT id FROM users WHERE role <> ?)';
        Db::exec("DELETE FROM sessions WHERE scope = 'admin' AND $others", [Permissions::OWNER]);
        Db::exec("DELETE FROM sign_in_tickets WHERE $others", [Permissions::OWNER]);
    }

    public static function end(): void
    {
        Security::saveOptions('lockdown', self::NONE);
    }
}
