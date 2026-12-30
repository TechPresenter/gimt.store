<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;

/** The history: every try to sign in to the panel. */
final class SignIns
{
    private const KEEP_DAYS = 180;
    /** For so long a network or browser counts as one that somebody works with. */
    private const KNOWN_DAYS = 60;
    /** Refused tries cost a stranger nothing. This many an hour from one network are written down. */
    private const REFUSED_PER_HOUR = 20;

    /**
     * @param 'ok'|'failed'|'blocked' $result
     * @param string|null $reason in words, as staff read it
     * @param 'app'|'email'|'recovery'|'trusted'|null $step
     */
    public static function add(Request $request, string $email, ?int $userId, string $result, ?string $reason = null, ?string $step = null): void
    {
        if ($result === 'blocked' && !RateLimiter::allow('sign-in-refused', $request->ip(), self::REFUSED_PER_HOUR, 3600)) {
            return;
        }
        Db::insert('sign_ins', [
            'user_id' => $userId,
            'email' => mb_substr($email, 0, 190),
            'result' => $result,
            'reason' => $reason,
            'second_step' => $step,
            'browser_hash' => $result === 'ok' ? Browser::hash($request) : null,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);
    }

    /** Did this person sign in with this browser before? */
    public static function knowsBrowser(Request $request, int $userId): bool
    {
        return Db::value("SELECT 1 FROM sign_ins WHERE user_id = ? AND result = 'ok' AND browser_hash = ? LIMIT 1", [$userId, Browser::hash($request)]) !== null;
    }

    /** Did this person, or anybody of the staff, sign in from this network lately? */
    public static function knowsNetwork(string $ip, ?int $userId = null): bool
    {
        [$whose, $params] = $userId === null ? ['', []] : [' AND user_id = ?', [$userId]];
        $known = Db::column("SELECT DISTINCT ip FROM sign_ins WHERE result = 'ok' AND ip IS NOT NULL AND created_at > NOW() - INTERVAL ? DAY$whose", [self::KNOWN_DAYS, ...$params]);
        return in_array(RateLimiter::network($ip), array_map(RateLimiter::network(...), $known), true);
    }

    /** For the daily cleanup. @return int deleted rows */
    public static function cleanup(): int
    {
        return Db::exec('DELETE FROM sign_ins WHERE created_at < NOW() - INTERVAL ? DAY', [self::KEEP_DAYS])
            + Db::exec('DELETE FROM sign_in_tickets WHERE expires_at < NOW()')
            + Db::exec('DELETE FROM sign_in_locks WHERE until < NOW()')
            + Db::exec('DELETE FROM trusted_devices WHERE expires_at < NOW()')
            + Db::exec('DELETE FROM address_rules WHERE expires_at < NOW()');
    }
}
