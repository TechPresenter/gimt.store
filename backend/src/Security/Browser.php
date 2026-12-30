<?php
declare(strict_types=1);

namespace Gimt\Security;

use Gimt\Analytics\Agent;
use Gimt\Core\App;
use Gimt\Core\Cookies;
use Gimt\Core\Request;
use Gimt\Support\Auth;

/** The browser somebody signs in with. A cookie without any rights tells whether it was here before. */
final class Browser
{
    public const COOKIE = 'gimt_admin_browser';
    private const TTL = 365 * 86400;

    /** What the database keeps of the cookie. A browser without one gets it now. */
    public static function hash(Request $request): string
    {
        $token = Cookies::queued(self::COOKIE) ?? $request->cookie(self::COOKIE);
        if ($token === null || !preg_match('/^[\w-]{43}$/D', $token)) {
            $token = Auth::newToken();
        }
        Cookies::set(self::COOKIE, $token, self::TTL, App::API . '/admin');
        return hash('sha256', $token);
    }

    /** "Chrome on Windows" */
    public static function name(?string $userAgent): string
    {
        ['browser' => $browser, 'os' => $os] = Agent::read((string) $userAgent);
        $browser = in_array($browser, ['Other', 'Other app'], true) ? 'Unknown browser' : $browser;
        return $os === 'Other' ? $browser : "$browser on $os";
    }
}
