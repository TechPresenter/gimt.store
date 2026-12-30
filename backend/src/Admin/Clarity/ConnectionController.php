<?php
declare(strict_types=1);

namespace Gimt\Admin\Clarity;

use DateTimeImmutable;
use Gimt\Admin\Integrations\SuperAdmin;
use Gimt\Clarity\Calls;
use Gimt\Clarity\ClarityException;
use Gimt\Clarity\Fetch;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Audit;
use Gimt\Support\Integrations;

/** /admin/analytics/clarity/connection: the API token of Microsoft Clarity, kept encrypted. The project ID is an ordinary setting. */
final class ConnectionController
{
    /** ClarityState */
    public function show(Request $request): Response
    {
        return Response::json(State::show($request));
    }

    /** PUT {token} */
    public function update(Request $request): Response
    {
        SuperAdmin::required($request);
        $token = self::token($request->validate(['token' => 'required|raw|max:4000'])['token']);
        $expires = self::expiry($token);
        if ($expires !== null && $expires < time()) {
            throw ApiException::validation(['token' => 'This token expired on ' . date('j M Y', $expires) . '. Create a new one in Clarity under Settings → Data Export.']);
        }
        Db::tx(static function () use ($request, $token, $expires): void {
            Integrations::save('clarity', ['expires_at' => $expires === null ? null : date(DATE_ATOM, $expires)], ['token' => $token]);
            Audit::log($request, 'integration.update', 'integration', 'clarity', 'Saved a new token of Microsoft Clarity');
        });
        return $this->show($request);
    }

    /** DELETE: forgets the token. The numbers fetched so far stay. */
    public function destroy(Request $request): Response
    {
        SuperAdmin::required($request);
        if (Integrations::row('clarity') === null) {
            throw ApiException::notFound('There is no saved connection.');
        }
        Db::tx(static function () use ($request): void {
            Integrations::remove('clarity');
            Audit::log($request, 'integration.delete', 'integration', 'clarity', 'Removed the token of Microsoft Clarity');
        });
        return $this->show($request);
    }

    /** POST …/check {token?}: asks with the typed token, or the saved one. Costs one of the ten requests of the day. */
    public function check(Request $request): Response
    {
        SuperAdmin::required($request);
        $typed = $request->validate(['token' => 'raw|max:4000'])['token'];
        $token = $typed === null ? Fetch::token() : self::token($typed);
        if ($token === '') {
            throw ApiException::validation(['token' => 'Enter the token from Clarity.']);
        }
        $now = new DateTimeImmutable();
        $left = Calls::left($now);
        try {
            $visits = (int) Fetch::latest($token, 'test', $now)['sessions'];
            [$ok, $message] = [true, 'Clarity accepts the token. It counted ' . number_format($visits) . ($visits === 1 ? ' visit' : ' visits') . ' in the last 24 hours.'];
        } catch (ClarityException $e) {
            [$ok, $message] = [false, $e->getMessage()];
        }
        $calls = State::calls($now);
        if ($left > 0) {
            $message .= " This test used one of the ten requests per day. Left for today: {$calls['left']}.";
        }
        return Response::json(['ok' => $ok, 'message' => $message, 'calls' => $calls]);
    }

    private static function token(#[\SensitiveParameter] string $token): string
    {
        $token = trim($token);
        if (!preg_match('#^[\w.+/=~-]{40,}$#', $token)) {
            throw ApiException::validation(['token' => 'This does not look like a token. It is one long word without spaces. Copy it in Clarity right after you created it.']);
        }
        return $token;
    }

    /** The token is a JWT, which may say until when it is valid. */
    private static function expiry(#[\SensitiveParameter] string $token): ?int
    {
        $claims = json_decode((string) base64_decode(strtr(explode('.', $token)[1] ?? '', '-_', '+/')), true);
        $expires = is_array($claims) ? $claims['exp'] ?? null : null;
        return is_int($expires) && $expires > 1_000_000_000 && $expires < 10_000_000_000 ? $expires : null;
    }
}
