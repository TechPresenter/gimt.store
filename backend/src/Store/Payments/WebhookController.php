<?php
declare(strict_types=1);

namespace Gimt\Store\Payments;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\Logger;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Money;
use Gimt\Support\Notifier;
use Gimt\Support\Settings;
use Throwable;

/**
 * POST /webhooks/cashfree. A notification is only a hint: the store asks Cashfree before it marks anything as paid,
 * and trusts the signed text alone only while Cashfree cannot be reached. Answers 2xx for everything a retry
 * would not change.
 */
final class WebhookController
{
    /** Cashfree repeats failed deliveries for hours. Replays inside this window meet the dedupe table. */
    private const MAX_AGE = 86400;
    private const MAX_AHEAD = 300;
    /** When a notification with a wrong signature came last; shown on the payments page. */
    public const REFUSED = 'webhooks:cashfree-refused';

    public function cashfree(Request $request): Response
    {
        if (!Settings::cashfreeConfigured()) {
            throw ApiException::notFound('This address does not exist.');
        }
        $body = $request->rawBody();
        $timestamp = $request->header('x-webhook-timestamp') ?? '';
        $signature = $request->header('x-webhook-signature') ?? '';
        $event = json_decode($body, true);
        // Nothing is believed yet: this only says whose secret must have signed it.
        $account = is_array($event) ? self::accountOf($event) : null;
        if (!self::isRecent($timestamp) || !PaymentService::gateway($account)->isSigned($body, $timestamp, $signature)) {
            Logger::warning('Cashfree webhook refused: bad signature or timestamp', ['ip' => $request->ip()]);
            if ($signature !== '') { // anything else did not come from Cashfree and says nothing about the keys
                FileCache::set(self::REFUSED, date('Y-m-d H:i:s'), 30 * 86400);
            }
            throw ApiException::unauthenticated('The signature is not valid.');
        }
        FileCache::forget(self::REFUSED);
        if (!is_array($event)) {
            return Response::json(['ok' => true]);
        }

        $key = hash('sha256', $timestamp . $body);
        $type = is_string($event['type'] ?? null) ? mb_substr($event['type'], 0, 60) : '';
        $isNew = Db::exec(
            'INSERT IGNORE INTO payment_webhooks (gateway, event_key, event_type, gateway_order_id, payload) VALUES (?, ?, ?, ?, ?)',
            ['cashfree', $key, $type, mb_substr((string) ($event['data']['order']['order_id'] ?? ''), 0, 80) ?: null, Logger::redact($event)],
        ) === 1;
        if (!$isNew && Db::value("SELECT processed_at FROM payment_webhooks WHERE gateway = 'cashfree' AND event_key = ?", [$key]) !== null) {
            return Response::json(['ok' => true, 'duplicate' => true]);
        }
        try {
            $note = self::process($type, (array) ($event['data'] ?? []));
        } catch (Throwable $e) {
            Logger::exception($e, ['webhook' => $type]);
            Db::update('payment_webhooks', ['error' => mb_substr($e->getMessage(), 0, 300)], ['gateway' => 'cashfree', 'event_key' => $key]);
            return Response::error('server_error', 'Please send this notification again.', 503);
        }
        Db::update('payment_webhooks', ['processed_at' => date('Y-m-d H:i:s'), 'error' => $note], ['gateway' => 'cashfree', 'event_key' => $key]);
        return Response::json(['ok' => true]);
    }

    /** The account of the payment a notification is about. A payment made before the keys were changed is signed with the earlier ones. */
    private static function accountOf(array $event): ?string
    {
        $reference = $event['data']['order']['order_id'] ?? $event['data']['refund']['order_id'] ?? null;
        return is_string($reference) ? Db::value("SELECT account FROM payments WHERE gateway = 'cashfree' AND gateway_order_id = ?", [$reference]) : null;
    }

    /** @return string|null why nothing was done */
    private static function process(string $type, array $data): ?string
    {
        return match ($type) {
            'PAYMENT_SUCCESS_WEBHOOK', 'PAYMENT_FAILED_WEBHOOK', 'PAYMENT_USER_DROPPED_WEBHOOK' => self::payment($type, $data),
            'REFUND_STATUS_WEBHOOK' => self::refund((array) ($data['refund'] ?? [])),
            'AUTO_REFUND_STATUS_WEBHOOK' => self::autoRefund($data),
            default => 'Not used by the store.',
        };
    }

    private static function payment(string $type, array $data): ?string
    {
        $order = (array) ($data['order'] ?? []);
        $payment = Db::one("SELECT * FROM payments WHERE gateway = 'cashfree' AND gateway_order_id = ?", [(string) ($order['order_id'] ?? '')]);
        if ($payment === null) {
            return 'Unknown order.';
        }
        if (in_array($payment['status'], ['success', 'refunded'], true)) {
            return 'Already recorded.';
        }
        $claimsPaid = $type === 'PAYMENT_SUCCESS_WEBHOOK';
        $reported = CashfreeGateway::payment((array) ($data['payment'] ?? []));
        try {
            $status = PaymentService::gateway($payment['account'])->status($payment['gateway_order_id']);
            if ($claimsPaid && $status['state'] !== 'paid') {
                throw new GatewayException('Cashfree does not show this payment as successful yet', unreachable: false);
            }
        } catch (GatewayException $e) {
            if (!$e->unreachable) {
                throw $e;
            }
            $isPaid = $claimsPaid && ($data['payment']['payment_status'] ?? '') === 'SUCCESS';
            $status = ['state' => $isPaid ? 'paid' : 'failed', 'payment' => $reported];
        }
        PaymentService::record($payment, $status);
        return null;
    }

    private static function refund(array $data): ?string
    {
        $refund = Db::one(
            "SELECT r.id, r.refund_ref, p.gateway_order_id, p.account FROM refunds r JOIN payments p ON p.id = r.payment_id
             WHERE r.refund_ref = ? AND p.gateway = 'cashfree' AND p.gateway_order_id = COALESCE(?, p.gateway_order_id)",
            [(string) ($data['refund_id'] ?? ''), $data['order_id'] ?? null],
        );
        if ($refund === null) {
            return self::outsideRefund($data);
        }
        PaymentService::settleRefund($refund['id'], self::refundStatus($refund, $refund['refund_ref']));
        return null;
    }

    /** Made in the Cashfree dashboard, not in this shop. */
    private static function outsideRefund(array $data): ?string
    {
        $reference = (string) ($data['refund_id'] ?? '');
        $payment = Db::one("SELECT * FROM payments WHERE gateway = 'cashfree' AND gateway_order_id = ? AND status IN ('success', 'refunded')", [(string) ($data['order_id'] ?? '')]);
        if ($payment === null || $reference === '') {
            return 'Unknown refund.';
        }
        $result = self::refundStatus($payment, $reference);
        if ($result['status'] === 'failed') {
            return 'A refund that did not go through.';
        }
        PaymentService::recordOutside($payment, $reference, Money::paise((float) ($data['refund_amount'] ?? 0)), $result);
        return null;
    }

    private static function refundStatus(array $payment, string $reference): array
    {
        return PaymentService::gateway($payment['account'])->refundStatus($payment['gateway_order_id'], $reference)
            ?? throw new GatewayException('Cashfree does not know this refund yet', unreachable: true);
    }

    /** Cashfree returned a payment by itself, for example one made after the session closed. Staff check it. */
    private static function autoRefund(array $data): string
    {
        $reference = (string) ($data['order']['order_id'] ?? $data['auto_refund']['order_id'] ?? '');
        $order = Db::one("SELECT o.id, o.order_number FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.gateway = 'cashfree' AND p.gateway_order_id = ?", [$reference]);
        Notifier::add('order', 'Cashfree refunded a payment by itself' . ($order === null ? '' : ": {$order['order_number']}"), 'Please compare the order with the Cashfree dashboard.', $order === null ? '/admin/payments' : "/admin/orders/{$order['id']}");
        return 'Reported to staff.';
    }

    /** Seconds or milliseconds since 1970. */
    private static function isRecent(string $timestamp): bool
    {
        if (!preg_match('/^\d{10}(\d{3})?$/', $timestamp)) {
            return false;
        }
        $age = time() - (int) substr($timestamp, 0, 10);
        return $age <= self::MAX_AGE && $age >= -self::MAX_AHEAD;
    }
}
