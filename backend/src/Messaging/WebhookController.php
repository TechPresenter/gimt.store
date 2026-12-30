<?php
declare(strict_types=1);

namespace Gimt\Messaging;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\Logger;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Integrations;
use Gimt\Support\Notifier;

/** POST /webhooks/snapkio. Snapkio signs "<unix time>.<raw body>" and repeats deliveries until it gets a 2xx. */
final class WebhookController
{
    /** Seconds a signed text stays valid, in both directions. */
    private const TOLERANCE = 300;
    /** When a notification with a wrong signature came last; shown on the WhatsApp page. */
    public const REFUSED = 'webhooks:snapkio-refused';

    public function snapkio(Request $request): Response
    {
        $secret = Integrations::snapkio()['webhook_secret'];
        if ($secret === '') {
            throw ApiException::notFound('This address does not exist.');
        }
        $body = $request->rawBody();
        $signature = $request->header('x-webhook-signature') ?? '';
        if (!self::isSigned($body, $signature, $secret)) {
            Logger::warning('Snapkio webhook refused: bad signature or timestamp', ['ip' => $request->ip()]);
            if ($signature !== '') { // anything else did not come from Snapkio and says nothing about the secret
                FileCache::set(self::REFUSED, date('Y-m-d H:i:s'), 30 * 86400);
            }
            throw ApiException::unauthenticated('The signature is not valid.');
        }
        FileCache::forget(self::REFUSED);
        $event = json_decode($body, true);
        $id = is_string($event['id'] ?? null) ? mb_substr($event['id'], 0, 64) : hash('sha256', $body);
        $type = is_string($event['type'] ?? null) ? mb_substr($event['type'], 0, 60) : '';
        if (Db::exec('INSERT IGNORE INTO whatsapp_webhooks (event_id, type) VALUES (?, ?)', [$id, $type]) === 0) {
            return Response::json(['ok' => true, 'duplicate' => true]);
        }
        if ($type === 'message.received') {
            Notifier::daily('contact', 'New WhatsApp message', 'Answer it in the inbox of Snapkio. If somebody wants no more messages, put the number on the opt-out list here.', '/admin/whatsapp?tab=consent');
        }
        return Response::json(['ok' => true]);
    }

    /** Header: "t=1766800000,v1=<hex>". While a secret is being replaced there are several v1. */
    private static function isSigned(string $body, string $header, #[\SensitiveParameter] string $secret): bool
    {
        if (!preg_match('/(?:^|,)\s*t=(\d{10})(?:,|$)/', $header, $time) || abs(time() - (int) $time[1]) > self::TOLERANCE) {
            return false;
        }
        $expected = hash_hmac('sha256', "$time[1].$body", $secret);
        preg_match_all('/(?:^|,)\s*v1=([0-9a-f]{64})(?=,|$)/', $header, $signatures);
        return array_filter($signatures[1], static fn (string $signature): bool => hash_equals($expected, $signature)) !== [];
    }
}
