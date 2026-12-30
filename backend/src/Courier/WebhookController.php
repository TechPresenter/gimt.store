<?php
declare(strict_types=1);

namespace Gimt\Courier;

use Gimt\Core\ApiException;
use Gimt\Core\FileCache;
use Gimt\Core\Logger;
use Gimt\Core\Request;
use Gimt\Core\Response;

/**
 * POST /webhooks/parcel-1, -2 and -3, each also with the token at the end. The messages are not signed, so they are only a
 * hint: the shop asks the partner itself what has happened, and a forged or repeated one changes nothing.
 */
final class WebhookController
{
    /** With the name of the partner: when a message came last, and when one with a wrong token. Shown on the page "Shipping partners". */
    public const LAST = 'webhooks:parcel-last-';
    public const REFUSED = 'webhooks:parcel-refused-';
    private const KEEP_SECONDS = 30 * 86400;

    public function receive(Request $request, string $partner, ?string $token = null): Response
    {
        $expected = Partners::secrets($partner)['webhook_token'];
        if ($expected === '') {
            throw ApiException::notFound('This address does not exist.');
        }
        $given = self::tokens($request, $token);
        if (array_filter($given, static fn (string $text): bool => hash_equals($expected, $text)) === []) {
            Logger::warning('Message of a shipping partner refused: wrong token', ['partner' => $partner, 'ip' => $request->ip()]);
            if ($given !== []) { // anything else did not come from the partner and says nothing about the token
                FileCache::set(self::REFUSED . $partner, date('Y-m-d H:i:s'), self::KEEP_SECONDS);
            }
            throw ApiException::unauthenticated('The token is not valid.');
        }
        FileCache::forget(self::REFUSED . $partner);
        FileCache::set(self::LAST . $partner, date('Y-m-d H:i:s'), self::KEEP_SECONDS);
        try {
            $awb = Partners::get($partner)->awbOf($request->body());
        } catch (ApiException | CourierException) {
            $awb = null; // unreadable, or without keys to ask with: the partner is thanked all the same, or it switches the address off
        }
        if ($awb !== null) {
            Following::news($partner, $awb);
        }
        return Response::json(['ok' => true]);
    }

    /** @return list<string> */
    private static function tokens(Request $request, ?string $inPath): array
    {
        $authorization = preg_replace('/^(?:token|bearer)\s+/i', '', $request->header('authorization') ?? '');
        return array_values(array_filter([$inPath, $request->header('x-api-key'), $request->header('x-webhook-token'), $authorization], static fn (?string $text): bool => ($text ?? '') !== ''));
    }
}
