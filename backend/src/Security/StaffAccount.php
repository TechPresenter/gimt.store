<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Support\Permissions;

/** What the account of a staff member needs beside users: the row in staff_security, which most people do not have at first. */
final class StaffAccount
{
    private const EMPTY = [
        'job_title' => null, 'totp_secret' => null, 'totp_since' => null, 'totp_pending' => null, 'totp_last_step' => null, 'recovery_codes' => null,
        'password_changed_at' => null, 'must_change_password' => 0, 'notify_new_device' => 1,
    ];

    public static function row(int $userId): array
    {
        return Db::one('SELECT ' . implode(', ', array_keys(self::EMPTY)) . ' FROM staff_security WHERE user_id = ?', [$userId]) ?? self::EMPTY;
    }

    /** @param array<string, mixed> $values column => value */
    public static function save(int $userId, array $values): void
    {
        $values = array_intersect_key($values, self::EMPTY);
        $columns = array_keys($values);
        Db::exec(
            'INSERT INTO staff_security (user_id, ' . implode(', ', $columns) . ') VALUES (?, ' . Db::in($columns) . ')
             ON DUPLICATE KEY UPDATE ' . implode(', ', array_map(static fn (string $column): string => "$column = VALUES($column)", $columns)),
            [$userId, ...array_values($values)],
        );
    }

    /**
     * What this person has to do before anything else works.
     *
     * @param array{role: string, created_at: string, ...} $user
     * @param array $account row()
     * @return 'password'|'two_factor'|null
     */
    public static function must(array $user, array $account, array $policy): ?string
    {
        // Before this module came nobody noted when a password was chosen; then the age of the account counts.
        $changedAt = strtotime($account['password_changed_at'] ?? $user['created_at']);
        $isOld = $policy['password_days'] > 0 && $changedAt < time() - $policy['password_days'] * 86400;
        return match (true) {
            $isOld, $account['must_change_password'] === 1 => 'password',
            $account['totp_since'] === null && in_array($user['role'], $policy['two_factor_roles'], true) => 'two_factor',
            default => null,
        };
    }

    /** The row of a staff member whom somebody with this role may manage: only people without more rights than their own. */
    public static function manageable(string $role, int $id): array
    {
        $member = Db::one("SELECT * FROM users WHERE id = ? AND role <> 'customer'", [$id]) ?? throw ApiException::notFound('This staff member no longer exists.');
        return Permissions::covers($role, $member['role']) ? $member : throw ApiException::forbidden("{$member['name']} has more rights than you. Ask a Super Admin.");
    }
}
