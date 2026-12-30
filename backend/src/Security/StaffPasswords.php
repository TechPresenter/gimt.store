<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Support\Permissions;
use SensitiveParameter;

/** Passwords of staff follow the policy, whichever way they are changed: panel, account page of the shop, link in an e-mail, console. */
final class StaffPasswords
{
    /** More than any policy asks for, so that a stricter one finds what it needs. */
    private const KEEP = 24;

    /** PasswordRule in words, for the field. */
    public static function rule(): string
    {
        ['password_min' => $min, 'password_history' => $history] = Policy::all();
        return "At least $min characters, " . ($history > 1 ? "not one of your last $history passwords." : 'not your present password.');
    }

    /**
     * Call inside a transaction, before the new hash is stored. Does nothing for customers.
     *
     * @throws ApiException validation_failed on "password"
     */
    public static function change(int $userId, #[SensitiveParameter] string $password): void
    {
        $user = Db::one('SELECT email, role, password_hash FROM users WHERE id = ? FOR UPDATE', [$userId]);
        if ($user === null || !Permissions::isStaff($user['role'])) {
            return;
        }
        ['password_min' => $min, 'password_history' => $history] = Policy::all();
        if (mb_strlen($password) < $min) {
            throw ApiException::validation(['password' => "Must be at least $min characters."]);
        }
        $older = $history > 1 ? Db::column('SELECT password_hash FROM password_history WHERE user_id = ? ORDER BY id DESC LIMIT ' . ($history - 1), [$userId]) : [];
        foreach ([$user['password_hash'], ...$older] as $hash) {
            if (password_verify($password, $hash)) {
                throw ApiException::validation(['password' => 'You have used this password before. Please choose a new one.']);
            }
        }
        Db::insert('password_history', ['user_id' => $userId, 'password_hash' => $user['password_hash']]);
        Db::exec(
            'DELETE FROM password_history WHERE user_id = ? AND id NOT IN (SELECT id FROM (SELECT id FROM password_history WHERE user_id = ? ORDER BY id DESC LIMIT ' . self::KEEP . ') newest)',
            [$userId, $userId],
        );
        StaffAccount::save($userId, ['password_changed_at' => date('Y-m-d H:i:s'), 'must_change_password' => 0]);
        // Whoever knew the old one does not get any further with it, and its owner is not locked out by their guesses.
        Db::delete('sign_in_tickets', ['user_id' => $userId]);
        TrustedDevices::forget($userId);
        Locks::lift($user['email']);
    }
}
