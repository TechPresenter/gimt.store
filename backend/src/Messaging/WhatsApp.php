<?php
declare(strict_types=1);

namespace Gimt\Messaging;

use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Email\Flows\Clock;
use Gimt\Store\Checkout\OrderService;
use Gimt\Support\Hooks;
use Gimt\Support\Integrations;
use Gimt\Support\Notifier;
use Gimt\Support\Phone;
use Gimt\Support\Settings;
use Throwable;

/**
 * WhatsApp messages through Snapkio. The shop only queues rows in whatsapp_outbox; "console whatsapp:send" (every
 * minute from cron) delivers. Nothing here ever throws into the shop.
 */
final class WhatsApp
{
    /** Minutes after queueing at which a message is tried. All within the 24 hours Snapkio remembers an idempotency key. */
    private const SCHEDULE = [0, 1, 10, 60, 360, 1380];
    /** An order update that arrives a day late does more harm than good. */
    private const MAX_AGE_HOURS = 24;
    /** Minutes everything waits while the account cannot send. */
    private const PAUSE = 15;
    /** Seconds one run may take, so that the other cron jobs get their turn. */
    private const MAX_SECONDS = 40;
    private const MAX_VALUE = 300;
    private const LOG = '/admin/whatsapp?tab=log';

    /** Connects the shop's events with the rules. Called from the routes file. */
    public static function listen(): void
    {
        Hooks::on('order.placed', static function (array $order, array $items): void {
            $context = ['order' => $order, 'items' => $items];
            if ($order['has_physical']) {
                self::event($order['payment_method'] === 'cod' ? 'cod_order' : 'order_placed', $context);
            }
            self::event('staff_order', $context);
        });
        Hooks::on('order.paid', static fn (array $order) => self::event('payment_received', ['order' => $order]));
        Hooks::on('ebook.ready', static fn (array $order, array $titles) => self::event('ebook_ready', ['order' => $order, 'titles' => $titles]));
        Hooks::on('order.shipped', static fn (array $order, array $shipment) => self::event('order_shipped', ['order' => $order, 'shipment' => $shipment]));
        Hooks::on('order.refunded', static fn (array $order, array $refund) => self::event('refund_done', ['order' => $order, 'refund' => $refund]));
        Hooks::on('order.status', static function (array $order, string $from, string $to, bool $notify): void {
            $event = ['out_for_delivery' => 'out_for_delivery', 'delivered' => 'order_delivered', 'cancelled' => 'order_cancelled'][$to] ?? null;
            if ($event !== null && $notify && $order['cancel_reason'] !== OrderService::EXPIRED) {
                self::event($event, ['order' => $order]);
            }
            if ($to === 'cancelled' && $from !== 'pending_payment') {
                self::event('staff_cancelled', ['order' => $order]);
            }
        });
        Hooks::on('quote.received', static fn (array $quote) => self::event('staff_quote', ['quote' => $quote]));
        Hooks::on('quote.sent', static fn (array $quote) => self::event('quote_sent', ['quote' => $quote]));
    }

    // ── Queueing ────────────────────────────────────────────

    /**
     * Queues the message of an event, if the owner has switched its rule on.
     *
     * @param array $context rows the event is about, see WhatsAppEvents::values()
     */
    public static function event(string $event, array $context): void
    {
        try {
            $definition = WhatsAppEvents::find($event);
            $rule = Db::one("SELECT * FROM whatsapp_rules WHERE event = ? AND is_active = 1 AND template <> ''", [$event]);
            if ($definition === null || $rule === null || !Settings::whatsappConfigured()) {
                return;
            }
            $message = [
                'event' => $event,
                'purpose' => $definition['purpose'],
                'user_id' => $context['order']['user_id'] ?? $context['quote']['user_id'] ?? $context['cart']['user_id'] ?? null,
                'order_id' => $context['order']['id'] ?? null,
                'template' => $rule['template'],
                'language' => $rule['language'],
                'body' => self::body(json_decode($rule['params'], true), WhatsAppEvents::values($context)),
            ];
            // One parcel, one refund, one quotation: each is announced once.
            $about = $context['refund']['refund_ref'] ?? $context['order']['id'] ?? null;
            if ($definition['purpose'] === 'staff') {
                foreach (Integrations::snapkio()['staff_phones'] as $phone) {
                    self::queue(['phone' => $phone, 'once_key' => $about === null ? null : "$event:$about:$phone"] + $message);
                }
                return;
            }
            $refusal = isset($context['quote']) && !$context['quote']['whatsapp_opt_in'] ? 'No consent: the box for messages on WhatsApp was not ticked in this request.' : null;
            $phone = $context['order']['contact_phone'] ?? $context['quote']['phone'] ?? $context['cart']['phone'] ?? '';
            self::queue(['phone' => $phone, 'once_key' => $about === null ? null : "$event:$about"] + $message, $refusal);
        } catch (Throwable $e) {
            Logger::exception($e, ['whatsapp_event' => $event]);
        }
    }

    /**
     * Queues an approved template for one person. Without consent nothing is sent, and the log says why.
     *
     * @param list<string> $body values of {{1}}, {{2}} …
     * @param array{user_id?: ?int, order_id?: ?int, purpose?: 'marketing'|'order'} $link who and what it is about.
     *        "marketing" (the default) needs the marketing consent, "order" the consent given for order_id
     * @return ?int id in whatsapp_outbox; null when nothing will be sent
     */
    public static function sendTemplate(string $phone, string $template, string $language, array $body, array $link = []): ?int
    {
        try {
            if (!Settings::whatsappConfigured()) {
                return null;
            }
            $orderId = $link['order_id'] ?? null;
            $queued = self::queue([
                'event' => null,
                'purpose' => ($link['purpose'] ?? '') === 'order' && $orderId !== null ? 'order' : 'marketing',
                'phone' => $phone,
                'user_id' => $link['user_id'] ?? null,
                'order_id' => $orderId,
                'template' => $template,
                'language' => $language,
                'body' => array_map(self::clean(...), array_values($body)),
            ]);
            return $queued['reason'] === null ? $queued['id'] : null;
        } catch (Throwable $e) {
            Logger::exception($e, ['whatsapp_template' => $template]);
            return null;
        }
    }

    /**
     * Sends a test at once and says how it went.
     *
     * @param list<string> $body
     * @return array{ok: bool, message: string}
     */
    public static function test(string $phone, string $template, string $language, array $body, int $userId, ?string $event): array
    {
        ['id' => $id, 'reason' => $refusal] = self::queue([
            'event' => $event, 'purpose' => 'test', 'phone' => $phone, 'user_id' => $userId, 'template' => $template, 'language' => $language, 'body' => array_map(self::clean(...), $body),
            'next_at' => date('Y-m-d H:i:s', time() + 600), // keeps a cron run from sending it as well
        ]);
        if ($refusal === null) {
            self::deliver(self::claim(Db::one('SELECT * FROM whatsapp_outbox WHERE id = ?', [$id])));
        }
        $result = Db::one('SELECT status, reason FROM whatsapp_outbox WHERE id = ?', [$id]);
        if ($result['status'] === 'queued') {
            Db::update('whatsapp_outbox', ['status' => 'failed'], ['id' => $id]);
        }
        return ['ok' => $result['status'] === 'sent', 'message' => $result['reason'] ?? 'Snapkio has taken the message. It should arrive within a few seconds.'];
    }

    // ── Sending ─────────────────────────────────────────────

    /**
     * Sends waiting messages; marketing not in the quiet hours. When the account itself cannot send, everything waits without
     * using up attempts.
     *
     * @return array{sent: int, failed: int}
     */
    public static function sendQueued(int $limit = 500): array
    {
        $result = ['sent' => 0, 'failed' => 0];
        if (!Settings::whatsappConfigured()) {
            return $result;
        }
        $result['failed'] = Db::exec(
            "UPDATE whatsapp_outbox SET status = 'failed', reason = LEFT(CONCAT('Not sent within ', ?, ' hours. ', COALESCE(reason, '')), 300) WHERE status = 'queued' AND queued_at < NOW() - INTERVAL ? HOUR",
            [self::MAX_AGE_HOURS, self::MAX_AGE_HOURS],
        );
        $kinds = Clock::quietUntil() === null ? '' : " AND purpose <> 'marketing'";
        $end = time() + self::MAX_SECONDS;
        foreach (Db::all("SELECT * FROM whatsapp_outbox WHERE status = 'queued' AND next_at <= NOW()$kinds ORDER BY next_at, id LIMIT ?", [$limit]) as $row) {
            if (time() >= $end) {
                break;
            }
            $claimed = self::claim($row);
            if ($claimed === null) {
                continue;
            }
            $canContinue = self::deliver($claimed);
            $status = Db::value('SELECT status FROM whatsapp_outbox WHERE id = ?', [$row['id']]);
            $result[$status === 'sent' ? 'sent' : 'failed'] += $status === 'skipped' ? 0 : 1;
            if (!$canContinue) {
                break;
            }
        }
        return $result;
    }

    /** Queues a failed message again. False when it is not a failed one. */
    public static function retry(int $id): bool
    {
        // A new key: Snapkio would answer the old one with the stored refusal.
        return Db::exec(
            "UPDATE whatsapp_outbox SET status = 'queued', reason = NULL, attempts = 0, queued_at = NOW(), next_at = NOW(), idempotency_key = ? WHERE id = ? AND status = 'failed' AND purpose <> 'test'",
            [self::newKey(), $id],
        ) === 1;
    }

    /** Lets waiting messages go at once, for example after new keys were saved. */
    public static function resume(): void
    {
        Db::exec("UPDATE whatsapp_outbox SET next_at = NOW() WHERE status = 'queued' AND next_at > NOW()");
    }

    // ── Internals ───────────────────────────────────────────

    /** @return ?array{id: int, reason: ?string} reason = why it will not be sent; null when this event was queued before */
    private static function queue(array $message, ?string $refusal = null): ?array
    {
        $phone = Phone::e164($message['phone']);
        $refusal ??= $phone === null
            ? 'This is not a mobile number.'
            : WhatsAppConsent::refusal($message['purpose'], $phone, $message['user_id'] ?? null, $message['order_id'] ?? null);
        try {
            $id = Db::insert('whatsapp_outbox', [
                'phone' => $phone ?? mb_substr($message['phone'], 0, 20),
                'status' => $refusal === null ? 'queued' : 'skipped',
                'reason' => $refusal,
                'idempotency_key' => self::newKey(),
            ] + $message);
        } catch (Throwable $e) {
            return Db::isDuplicate($e) ? null : throw $e;
        }
        return ['id' => $id, 'reason' => $refusal];
    }

    /** Raising the attempt count claims the row. If this process dies, the row is tried again under the same key. */
    private static function claim(array $row): ?array
    {
        $claimed = Db::exec("UPDATE whatsapp_outbox SET attempts = attempts + 1, next_at = NOW() + INTERVAL 2 MINUTE WHERE id = ? AND attempts = ? AND status = 'queued'", [$row['id'], $row['attempts']]);
        return $claimed === 0 ? null : ['attempts' => $row['attempts'] + 1] + $row;
    }

    /** @return bool false when the account cannot send at the moment, so that the others need not be tried */
    private static function deliver(array $row): bool
    {
        $refusal = WhatsAppConsent::refusal($row['purpose'], $row['phone'], $row['user_id'], $row['order_id']);
        if ($refusal !== null) {
            Db::update('whatsapp_outbox', ['status' => 'skipped', 'reason' => $refusal], ['id' => $row['id']]);
            return true;
        }
        ['api_key' => $key, 'phone_number_id' => $number] = Integrations::snapkio();
        $snapkio = new Snapkio($key);
        if (in_array($row['purpose'], ['order', 'marketing'], true)) {
            WhatsAppConsent::share($snapkio, $row['phone']);
        }
        try {
            $messageId = $snapkio->send($number, $row['phone'], $row['template'], $row['language'], json_decode($row['body'], true), $row['idempotency_key']);
        } catch (SnapkioException $e) {
            return self::failed($row, $e);
        }
        Db::update('whatsapp_outbox', ['status' => 'sent', 'reason' => null, 'message_id' => $messageId, 'sent_at' => date('Y-m-d H:i:s')], ['id' => $row['id']]);
        if ((Integrations::row('snapkio')['check']['ok'] ?? null) === false) {
            Integrations::checked('snapkio', true, 'Messages are going out again.');
        }
        return true;
    }

    private static function failed(array $row, SnapkioException $e): bool
    {
        Logger::warning('WhatsApp message not sent', ['outbox_id' => $row['id'], 'kind' => $e->kind, 'error' => $e->getMessage()]);
        if ($e->kind === 'busy' || $e->kind === 'account') {
            $seconds = $e->kind === 'busy' ? $e->retryAfter : self::PAUSE * 60;
            Db::update('whatsapp_outbox', [
                'attempts' => $row['attempts'] - 1,
                'reason' => $e->getMessage(),
                // Snapkio may keep a refusal under its key and repeat it, even after the reason is gone.
                'idempotency_key' => $e->kind === 'account' && $e->wasRefused ? self::newKey() : $row['idempotency_key'],
            ], ['id' => $row['id']]);
            Db::exec("UPDATE whatsapp_outbox SET next_at = GREATEST(next_at, NOW() + INTERVAL ? SECOND) WHERE status = 'queued'", [$seconds]);
            if ($e->kind === 'account') {
                Integrations::checked('snapkio', false, $e->getMessage());
                Notifier::daily('contact', 'WhatsApp messages are not being sent', "They wait up to a day. {$e->getMessage()}", '/admin/whatsapp');
            }
            return false;
        }
        $next = $e->kind === 'temporary' ? self::SCHEDULE[$row['attempts']] ?? null : null;
        if ($next !== null) {
            Db::exec('UPDATE whatsapp_outbox SET reason = ?, next_at = GREATEST(queued_at + INTERVAL ? MINUTE, NOW() + INTERVAL 1 MINUTE) WHERE id = ?', [$e->getMessage(), $next, $row['id']]);
            return true;
        }
        Db::update('whatsapp_outbox', ['status' => 'failed', 'reason' => $e->getMessage()], ['id' => $row['id']]);
        if ($row['purpose'] !== 'test') {
            Notifier::daily('contact', "WhatsApp message \"{$row['template']}\" was not sent", $e->getMessage(), self::LOG);
        }
        return true;
    }

    /**
     * @param list<array{type: 'value'|'text', value: string}> $params
     * @param array<string, string> $values
     * @return list<string>
     */
    public static function body(array $params, array $values): array
    {
        return array_map(static fn (array $param): string => self::clean($param['type'] === 'value' ? $values[$param['value']] ?? '' : $param['value']), $params);
    }

    /** WhatsApp refuses empty values, line breaks and long runs of spaces. */
    private static function clean(string $value): string
    {
        $value = trim(preg_replace('/\s+/u', ' ', $value));
        return $value === '' ? '-' : mb_strimwidth($value, 0, self::MAX_VALUE, '…');
    }

    private static function newKey(): string
    {
        return 'gimt-' . bin2hex(random_bytes(16));
    }
}
