<?php
declare(strict_types=1);

namespace Gimt\Core;

/**
 * Browsers cannot add a custom header to a cross-site form post, and a cross-site fetch with one
 * needs a CORS preflight that this API never answers. Origin is checked as a second layer.
 */
final class Csrf
{
    /** Messages of other services: they cannot send our header and prove themselves by a signature. */
    public const WEBHOOKS = '/api/v1/webhooks/';

    public static function check(Request $request, callable $next): Response
    {
        if (!in_array($request->method, ['GET', 'HEAD', 'OPTIONS'], true) && !str_starts_with($request->path, self::WEBHOOKS)) {
            $origin = $request->header('origin');
            $allowed = [Config::str('app.url'), ...Config::list('app.origins')];
            if ($request->header('x-gimt-client') !== 'web' || ($origin !== null && !in_array($origin, $allowed, true))) {
                throw ApiException::forbidden('This request was blocked for your security. Please refresh the page and try again.');
            }
        }
        return $next($request);
    }
}
