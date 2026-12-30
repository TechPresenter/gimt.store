<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Support\Audit;

/** The rules for signing in to the panel, changed under Security. Read them only while Security::ready(). */
final class Policy
{
    /** name => [min, max] */
    public const LIMITS = [
        'attempts' => [3, 20],
        'lock_minutes' => [1, 1440],
        'idle_minutes' => [5, 480],
        'max_devices' => [0, 50],
        'trust_days' => [0, 90],
        'password_min' => [10, 64],
        'password_history' => [0, 24],
        'password_days' => [0, 730],
    ];
    private const DEFAULTS = [
        'attempts' => 5,
        'lock_minutes' => 15,
        'idle_minutes' => 120,
        'max_devices' => 5,
        'trust_days' => 30,
        'password_min' => 12,
        'password_history' => 5,
        'password_days' => 0,
        'block_address' => true,
        'email_codes' => false,
        'otp_login' => true,
        'two_factor_roles' => [],
    ];
    private const OPTION = 'policy';

    /** @return array{attempts: int, lock_minutes: int, idle_minutes: int, max_devices: int, trust_days: int, password_min: int, password_history: int, password_days: int, block_address: bool, email_codes: bool, otp_login: bool, two_factor_roles: list<string>} */
    public static function all(): array
    {
        return Security::options(self::OPTION, self::DEFAULTS);
    }

    public static function get(string $name): mixed
    {
        return self::all()[$name];
    }

    public static function save(array $values): void
    {
        $before = self::all();
        Security::saveOptions(self::OPTION, array_replace($before, $values));
        Audit::compare($before, $values);
    }

    /** Without a mail server the switch does nothing, or nobody could sign in any more. */
    public static function usesEmailCodes(): bool
    {
        return self::get('email_codes') && Security::mailReady();
    }

    /**
     * Signing in with a code by e-mail in place of the password. Not while such codes are the second step: one mailbox
     * would then be both steps.
     *
     * @return 'ready'|'no_mail'|'off'
     */
    public static function otpLogin(): string
    {
        return match (true) {
            !self::get('otp_login') || self::get('email_codes') => 'off',
            !Security::mailReady() => 'no_mail',
            default => 'ready',
        };
    }
}
