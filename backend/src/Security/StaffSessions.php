<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\Db;
use Gimt\Support\Auth;
use Gimt\Support\Format;
use Gimt\Support\Permissions;

/** Who is signed in to the panel, and for how long. Support\Auth reads the session of a request and asks here whether it still counts. */
final class StaffSessions
{
    /** Work is noted at most so often. Shorter than any time in the policy, so nobody is signed out early. */
    public const RENEW_AFTER = 15;

    /**
     * OwnSecurity, or null when the session is over: nothing was done for too long, or the panel is locked down.
     *
     * @param array $user the row of the signed-in person
     * @param int $idle seconds since the last activity
     * @param bool $isWork does this request start the time again?
     */
    public static function state(array $user, int $idle, bool $isWork = true): ?array
    {
        $policy = Policy::all();
        $seconds = 60 * $policy['idle_minutes'];
        if ($idle >= $seconds || !Lockdown::admits($user['role'])) {
            return null;
        }
        $account = StaffAccount::row($user['id']);
        return [
            'two_factor' => TwoFactor::isOn($account),
            'must' => StaffAccount::must($user, $account, $policy),
            'idle_seconds' => $seconds,
            'seconds_left' => $isWork && $idle > self::RENEW_AFTER ? $seconds : $seconds - $idle,
        ];
    }

    /** Signs out the oldest devices of a person when there are more than the policy allows. */
    public static function limit(int $userId): void
    {
        $max = Policy::get('max_devices');
        $all = $max === 0 ? [] : array_column(self::alive($userId, 's.id DESC'), 'id');
        if (count($all) > $max) {
            Db::delete('sessions', ['id' => array_slice($all, $max)]);
        }
    }

    /** SignedInDevice[] @param int $current session of this request */
    public static function devices(int $userId, int $current): array
    {
        return array_map(static fn (array $row): array => self::device($row, $current), self::alive($userId));
    }

    /** StaffSession[]: everybody */
    public static function all(int $current): array
    {
        return array_map(static fn (array $row): array => self::device($row, $current) + [
            'user_id' => $row['user_id'],
            'user' => $row['name'],
            'role_label' => Permissions::label($row['role']),
        ], self::alive());
    }

    /** @return array<int, int> user id => devices signed in now */
    public static function counts(): array
    {
        return array_count_values(array_column(self::alive(), 'user_id'));
    }

    /** Devices of the whole team that are signed in now, without the one of this request. */
    public static function others(int $current): int
    {
        return count(array_filter(self::alive(), static fn (array $row): bool => $row['id'] !== $current));
    }

    /** Signs one device of a person out of the panel. False = it was signed out already. */
    public static function end(int $userId, int $id): bool
    {
        return Db::delete('sessions', ['scope' => Auth::ADMIN, 'user_id' => $userId, 'id' => $id]) === 1;
    }

    /** All devices of a person but one, also those that are between password and code. Their account in the shop stays signed in. */
    public static function endAll(int $userId, int $except = 0): void
    {
        Db::exec("DELETE FROM sessions WHERE scope = 'admin' AND user_id = ? AND id <> ?", [$userId, $except]);
        Db::delete('sign_in_tickets', ['user_id' => $userId]);
    }

    /** The whole team on all devices but one, also whoever is between password and code. */
    public static function endOthers(int $except): void
    {
        Db::exec("DELETE FROM sessions WHERE scope = 'admin' AND id <> ?", [$except]);
        Db::exec('DELETE FROM sign_in_tickets');
    }

    /** Sessions that still count: the row of one that is over stays until somebody opens it or the daily cleanup. */
    private static function alive(?int $userId = null, string $order = 's.last_seen_at DESC, s.id DESC'): array
    {
        return Db::all(
            "SELECT s.id, s.user_id, s.ip, s.user_agent, s.created_at, s.last_seen_at, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
             WHERE s.scope = 'admin' AND s.expires_at > NOW() AND s.last_seen_at > NOW() - INTERVAL ? MINUTE AND u.status = 'active' AND u.role <> 'customer' AND (? IS NULL OR s.user_id = ?)
             ORDER BY $order",
            [Policy::get('idle_minutes'), $userId, $userId],
        );
    }

    private static function device(array $row, int $current): array
    {
        return [
            'id' => $row['id'],
            'device' => Browser::name($row['user_agent']),
            'ip' => $row['ip'],
            'started_at' => Format::iso($row['created_at']),
            'last_seen_at' => Format::iso($row['last_seen_at']),
            'is_current' => $row['id'] === $current,
        ];
    }
}
