<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\ApiException;
use Gimt\Core\Crypto;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Support\Settings;
use RuntimeException;

/** The second step for signing in: authenticator app and recovery codes of one person. */
final class TwoFactor
{
    private const RECOVERY_CODES = 10;

    /** @param array $account StaffAccount::row() */
    public static function isOn(array $account): bool
    {
        return $account['totp_since'] !== null;
    }

    /**
     * A secret for a new app. Until its first code was right, everything stays as it was.
     *
     * @return array{secret: string, uri: string} TwoFactorSetup
     */
    public static function start(int $userId, string $email): array
    {
        self::needsKey();
        $secret = Totp::newSecret();
        StaffAccount::save($userId, ['totp_pending' => Crypto::encrypt($secret, self::context($userId))]);
        return ['secret' => implode(' ', str_split($secret, 4)), 'uri' => Totp::uri($secret, Settings::get('store_name'), $email)];
    }

    /**
     * Switches the new app on when its code is right. The one used before stops working, and so do computers that skipped the code.
     *
     * @return list<string> the recovery codes
     */
    public static function confirm(int $userId, string $code): array
    {
        $sealed = StaffAccount::row($userId)['totp_pending'] ?? throw ApiException::conflict('Please start again: no app is waiting for its first code.');
        $secret = self::open($userId, $sealed);
        $step = $secret === null ? null : Totp::match($secret, self::plain($code), null);
        if ($step === null) {
            throw ApiException::validation(['code' => 'This code is not right. Use the newest one, and check that your phone sets its clock by itself.']);
        }
        $codes = self::newCodes();
        // Two windows at once: only one of them gets the codes.
        $isMine = Db::exec(
            'UPDATE staff_security SET totp_secret = totp_pending, totp_pending = NULL, totp_since = NOW(), totp_last_step = ?, recovery_codes = ? WHERE user_id = ? AND totp_pending = ?',
            [$step, self::signed($userId, $codes), $userId, $sealed],
        ) === 1;
        if (!$isMine) {
            throw ApiException::conflict('This was just done in another window.');
        }
        TrustedDevices::forget($userId);
        return $codes;
    }

    /** @return list<string> new recovery codes; the old ones stop working */
    public static function renewCodes(int $userId): array
    {
        self::needsKey();
        $codes = self::newCodes();
        StaffAccount::save($userId, ['recovery_codes' => self::signed($userId, $codes)]);
        return $codes;
    }

    public static function off(int $userId): void
    {
        StaffAccount::save($userId, ['totp_secret' => null, 'totp_since' => null, 'totp_pending' => null, 'totp_last_step' => null, 'recovery_codes' => null]);
        TrustedDevices::forget($userId);
    }

    /** Uses up a code of the app or a recovery code. Null when it is neither, or was used before. @return 'app'|'recovery'|null */
    public static function check(int $userId, string $code): ?string
    {
        $code = self::plain($code);
        return match (true) {
            preg_match('/^\d{6}$/D', $code) === 1 => self::useAppCode($userId, $code) ? 'app' : null,
            preg_match('/^[A-Z2-7]{10}$/D', $code) === 1 => self::useRecoveryCode($userId, $code) ? 'recovery' : null,
            default => null,
        };
    }

    /** As people type it: "123 456", "abcde-fghij". */
    public static function plain(string $code): string
    {
        return strtoupper(preg_replace('/[\s-]+/', '', $code));
    }

    /** Without APP_KEY nobody can have a second step. */
    public static function needsKey(): void
    {
        if (!Crypto::isReady()) {
            throw ApiException::conflict('This is not possible yet, because this server has no APP_KEY to encrypt with. Run "php bin/console.php key:generate" on the server and put the line into backend/.env.');
        }
    }

    private static function useAppCode(int $userId, string $code): bool
    {
        $account = StaffAccount::row($userId);
        $secret = self::isOn($account) ? self::open($userId, $account['totp_secret']) : null;
        $step = $secret === null ? null : Totp::match($secret, $code, $account['totp_last_step']);
        // Asked again in the database: of two requests with the same code only one gets through.
        return $step !== null && Db::exec(
            'UPDATE staff_security SET totp_last_step = ? WHERE user_id = ? AND totp_secret = ? AND (totp_last_step IS NULL OR totp_last_step < ?)',
            [$step, $userId, $account['totp_secret'], $step],
        ) === 1;
    }

    private static function useRecoveryCode(int $userId, string $code): bool
    {
        return Crypto::isReady() && Db::tx(static function () use ($userId, $code): bool {
            $stored = Db::value('SELECT recovery_codes FROM staff_security WHERE user_id = ? AND totp_since IS NOT NULL FOR UPDATE', [$userId]);
            $signatures = $stored === null ? [] : json_decode($stored, true);
            $left = array_values(array_filter($signatures, static fn (string $signature): bool => !Crypto::isSigned("$userId|$code", 'recovery-code', $signature)));
            if (count($left) === count($signatures)) {
                return false;
            }
            Db::update('staff_security', ['recovery_codes' => $left], ['user_id' => $userId]);
            return true;
        });
    }

    /** @return list<string> "ABCDE-FGHIJ", 50 random bits each */
    private static function newCodes(): array
    {
        return array_map(static fn (): string => implode('-', str_split(substr(Totp::encode(random_bytes(7)), 0, 10), 5)), range(1, self::RECOVERY_CODES));
    }

    /** Signed with APP_KEY: a copy of the database alone does not help to find them by trying. */
    private static function signed(int $userId, array $codes): array
    {
        return array_map(static fn (string $code): string => Crypto::sign("$userId|" . self::plain($code), 'recovery-code'), $codes);
    }

    private static function open(int $userId, string $sealed): ?string
    {
        try {
            return Crypto::decrypt($sealed, self::context($userId));
        } catch (RuntimeException $e) {
            // APP_KEY was changed: "console security:reset-two-factor" is the way back in.
            Logger::error('The secret of an authenticator app cannot be read', ['user' => $userId, 'error' => $e->getMessage()]);
            return null;
        }
    }

    /** A secret copied to another account cannot be opened there. */
    private static function context(int $userId): string
    {
        return "totp:$userId";
    }
}
