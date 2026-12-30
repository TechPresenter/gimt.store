<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Core\App;
use Gimt\Core\Cookies;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Support\Auth;
use Gimt\Support\Format;

/** Computers that skip the code for some days. The password is always needed. */
final class TrustedDevices
{
    public const COOKIE = 'gimt_admin_device';

    /** Has this person trusted this computer? Fewer days in the policy count for computers trusted before, too. */
    public static function knows(Request $request, int $userId): bool
    {
        $token = $request->cookie(self::COOKIE);
        $id = $token === null ? null : Db::value(
            'SELECT id FROM trusted_devices WHERE token_hash = ? AND user_id = ? AND expires_at > NOW() AND created_at > NOW() - INTERVAL ? DAY',
            [hash('sha256', $token), $userId, Policy::get('trust_days')],
        );
        if ($id === null) {
            return false;
        }
        Db::update('trusted_devices', ['last_used_at' => date('Y-m-d H:i:s'), 'ip' => $request->ip(), 'user_agent' => $request->userAgent()], ['id' => $id]);
        return true;
    }

    public static function add(Request $request, int $userId): void
    {
        $days = Policy::get('trust_days');
        if ($days === 0) {
            return;
        }
        $token = Auth::newToken();
        Db::insert('trusted_devices', [
            'user_id' => $userId,
            'token_hash' => hash('sha256', $token),
            'user_agent' => $request->userAgent(),
            'ip' => $request->ip(),
            'expires_at' => date('Y-m-d H:i:s', time() + $days * 86400),
        ]);
        Cookies::set(self::COOKIE, $token, $days * 86400, App::API . '/admin');
    }

    /** One of them, or all. @return int how many */
    public static function forget(int $userId, ?int $id = null): int
    {
        return Db::delete('trusted_devices', ['user_id' => $userId] + ($id === null ? [] : ['id' => $id]));
    }

    /** TrustedDevice[] */
    public static function list(int $userId): array
    {
        $days = Policy::get('trust_days');
        return array_map(static fn (array $row): array => [
            'id' => $row['id'],
            'device' => Browser::name($row['user_agent']),
            'ip' => $row['ip'],
            'last_used_at' => Format::iso($row['last_used_at']),
            'expires_at' => Format::iso($row['ends_at']),
        ], Db::all(
            'SELECT id, user_agent, ip, last_used_at, LEAST(expires_at, created_at + INTERVAL ? DAY) AS ends_at FROM trusted_devices WHERE user_id = ? AND expires_at > NOW() AND created_at > NOW() - INTERVAL ? DAY ORDER BY last_used_at DESC, id DESC',
            [$days, $userId, $days],
        ));
    }
}
