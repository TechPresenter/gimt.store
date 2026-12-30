<?php
declare(strict_types=1);

namespace Gimt\Admin;

use Gimt\Core\ApiException;
use Gimt\Core\Crypto;
use Gimt\Core\Request;
use Gimt\Core\Response;

/**
 * Lets the admin panel ask the Next server for fresh pages. The session cookie of the staff is only sent to the API, so the
 * browser fetches a pass here and hands it over, and the Next server asks whether it is genuine. A pass to look at the
 * closed shop lasts a working day; the Next server keeps it in a cookie, and Features::need() lets its owner try things.
 */
final class ShopPass
{
    public const LOOK_COOKIE = 'gimt_look';
    private const TTL = 60;
    private const TTL_LOOK = 12 * 3600;
    private const PURPOSE = 'shop-pass';

    /** POST /admin/shop-pass {look?} → {pass} */
    public function issue(Request $request): Response
    {
        ['look' => $look] = $request->validate(['look' => 'bool']);
        $until = (string) (time() + ($look ? self::TTL_LOOK : self::TTL));
        return Response::json(['pass' => "$until." . Crypto::sign($until, self::PURPOSE)]);
    }

    /** POST /shop-pass {pass} → {ok: true}, or 403 */
    public function check(Request $request): Response
    {
        ['pass' => $pass] = $request->validate(['pass' => 'required|string|max:80']);
        return self::isGood($pass) ? Response::json(['ok' => true]) : throw ApiException::forbidden();
    }

    public static function isGood(string $pass): bool
    {
        [$until, $signature] = explode('.', $pass, 2) + [1 => ''];
        return Crypto::isSigned($until, self::PURPOSE, $signature) && (int) $until >= time();
    }
}
