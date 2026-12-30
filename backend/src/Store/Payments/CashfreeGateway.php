<?php
declare(strict_types=1);

namespace Gimt\Store\Payments;

use Gimt\Core\Config;
use Gimt\Core\Http;
use Gimt\Core\Logger;
use Gimt\Support\Integrations;
use Gimt\Support\Money;
use Gimt\Support\Notifier;
use RuntimeException;

/** Cashfree PG over its REST API; the facts it relies on are in docs/INTEGRATIONS.md. Keys come from Integrations. */
final class CashfreeGateway implements PaymentGateway
{
    private const HOSTS = ['production' => 'https://api.cashfree.com/pg', 'sandbox' => 'https://sandbox.cashfree.com/pg'];
    private const TIMEOUT = 12;
    /** What the payments page offers => values of order_meta.payment_methods. */
    public const METHODS = [
        'upi' => 'upi',
        'cards' => 'cc,dc,ccc,ppc',
        'netbanking' => 'nb',
        'wallets' => 'app',
        'paylater' => 'paylater',
        'emi' => 'ccemi,dcemi,cardlessemi',
    ];
    private const REFUND_STATES = ['SUCCESS' => 'success', 'PENDING' => 'pending', 'PENDING_APPROVAL' => 'pending', 'ONHOLD' => 'pending', 'CANCELLED' => 'failed', 'REJECTED' => 'failed'];

    /**
     * @param ?string $host another base address, for tests
     * @param ?string $account payments.account of the payment to ask about; null = the present account
     */
    public function __construct(private readonly ?string $host = null, private readonly ?string $account = null)
    {
    }

    public static function mode(): string
    {
        return Integrations::cashfree()['mode'];
    }

    /**
     * Asks for an order that does not exist: nothing is created, and only the right keys get the answer "not found".
     *
     * @param array{app_id: string, secret_key: string, mode: string} $keys
     * @return array{ok: bool, message: string}
     */
    public function check(array $keys): array
    {
        $place = $keys['mode'] === 'production' ? 'live' : 'test';
        try {
            ['status' => $status] = Http::request('GET', $this->address($keys['mode']) . '/orders/check-' . bin2hex(random_bytes(8)), null, self::headers($keys), self::TIMEOUT);
        } catch (RuntimeException) {
            return ['ok' => false, 'message' => 'Cashfree did not answer. Please try again in a moment.'];
        }
        return match (true) {
            $status === 404 => ['ok' => true, 'message' => "Cashfree accepts these $place keys."],
            in_array($status, [401, 403], true) => ['ok' => false, 'message' => self::refusal($place)],
            default => ['ok' => false, 'message' => "Cashfree gave an unexpected answer (code $status). Please try again later."],
        };
    }

    public function createOrder(array $order): string
    {
        $address = Config::webhook('cashfree');
        $webhook = str_starts_with($address, 'https://') ? ['notify_url' => $address] : [];
        $response = $this->call('POST', '/orders', [
            'order_id' => $order['id'],
            'order_amount' => Money::rupees($order['amount']),
            'order_currency' => $order['currency'],
            'customer_details' => [
                'customer_id' => $order['customer_id'],
                'customer_name' => $order['name'],
                'customer_email' => $order['email'],
                'customer_phone' => $order['phone'],
            ],
            'order_meta' => ['return_url' => Config::url('/checkout/result?order=' . rawurlencode($order['order_number']))] + $webhook + self::paymentMethods(),
            'order_expiry_time' => $order['expires_at'],
            'order_note' => "Order {$order['order_number']}",
        ], "create-{$order['id']}");
        $session = $response['payment_session_id'] ?? '';
        if (!is_string($session) || $session === '') {
            throw new GatewayException('Cashfree returned no payment session', unreachable: true);
        }
        return $session;
    }

    public function status(string $id): array
    {
        $order = $this->call('GET', '/orders/' . rawurlencode($id), missingIsNull: true);
        if ($order === null) {
            return ['state' => 'closed', 'payment' => null]; // the account it was opened with does not know it, so nobody can pay it
        }
        $payments = array_values(array_filter($this->call('GET', '/orders/' . rawurlencode($id) . '/payments'), is_array(...)));
        $state = (string) ($order['order_status'] ?? '');
        $success = array_values(array_filter($payments, static fn (array $p): bool => ($p['payment_status'] ?? '') === 'SUCCESS'));
        if ($state === 'PAID' && $success !== []) {
            // The order amount is what we asked for; the payment must cover exactly that.
            return ['state' => 'paid', 'payment' => self::payment($success[0])];
        }
        usort($payments, static fn (array $a, array $b): int => strcmp((string) ($b['payment_time'] ?? ''), (string) ($a['payment_time'] ?? '')));
        $last = $payments[0] ?? null;
        return [
            'state' => match (true) {
                $state === 'PAID' => 'pending', // paid, but the payment is not listed yet: ask again
                $state !== 'ACTIVE' => 'closed',
                $last === null => 'open',
                ($last['payment_status'] ?? '') === 'PENDING' => 'pending',
                in_array($last['payment_status'] ?? '', ['FAILED', 'USER_DROPPED', 'VOID', 'CANCELLED'], true) => 'failed',
                default => 'open',
            },
            'payment' => $last === null ? null : self::payment($last),
        ];
    }

    public function refund(string $id, string $refundRef, int $amount, string $note): array
    {
        return $this->refundResult($this->call('POST', '/orders/' . rawurlencode($id) . '/refunds', [
            'refund_amount' => Money::rupees($amount),
            'refund_id' => $refundRef,
            'refund_note' => str_pad(mb_substr($note, 0, 100), 3, '.'),
            'refund_speed' => 'STANDARD',
        ], "refund-$id-$refundRef"));
    }

    public function refundStatus(string $id, string $refundRef): ?array
    {
        $response = $this->call('GET', '/orders/' . rawurlencode($id) . '/refunds/' . rawurlencode($refundRef), missingIsNull: true);
        return $response === null ? null : $this->refundResult($response);
    }

    public function isSigned(string $rawBody, string $timestamp, string $signature): bool
    {
        $keys = Integrations::cashfreeKeys($this->account);
        return $keys !== null && hash_equals(base64_encode(hash_hmac('sha256', $timestamp . $rawBody, $keys['secret_key'], true)), $signature);
    }

    /** A payment object from the API or from data.payment of a webhook. */
    public static function payment(array $payment): array
    {
        return [
            'payment_id' => (string) ($payment['cf_payment_id'] ?? ''),
            'amount' => Money::paise((float) ($payment['payment_amount'] ?? 0)),
            'currency' => (string) ($payment['payment_currency'] ?? ''),
            'method' => isset($payment['payment_group']) ? mb_substr((string) $payment['payment_group'], 0, 40) : null,
            'message' => isset($payment['payment_message']) ? mb_substr((string) $payment['payment_message'], 0, 300) : null,
            'raw' => Logger::redact($payment),
        ];
    }

    private function refundResult(array $response): array
    {
        return [
            'id' => isset($response['cf_refund_id']) ? (string) $response['cf_refund_id'] : null,
            'status' => self::REFUND_STATES[$response['refund_status'] ?? ''] ?? 'pending',
        ];
    }

    /** @throws GatewayException */
    private function call(string $method, string $path, ?array $body = null, ?string $idempotency = null, bool $missingIsNull = false): ?array
    {
        $keys = Integrations::cashfreeKeys($this->account) ?? throw new GatewayException('The Cashfree keys of this payment are not stored', unreachable: false);
        $headers = self::headers($keys) + ($idempotency === null ? [] : ['x-idempotency-key' => self::uuid($idempotency)]);
        try {
            $response = Http::request($method, $this->address($keys['mode']) . $path, $body, $headers, self::TIMEOUT);
        } catch (RuntimeException $e) {
            throw new GatewayException($e->getMessage(), unreachable: true);
        }
        ['status' => $status, 'json' => $json] = $response;
        $this->noteKeys(!in_array($status, [401, 403], true), $keys['mode']);
        if ($status >= 200 && $status < 300 && is_array($json)) {
            return $json;
        }
        if ($status === 404 && $missingIsNull) {
            return null;
        }
        $reason = is_array($json) ? implode(': ', array_filter([(string) ($json['code'] ?? ''), (string) ($json['message'] ?? '')])) : 'unreadable answer';
        Logger::error('Cashfree call failed', ['call' => "$method $path", 'status' => $status, 'reason' => mb_substr($reason, 0, 300)]);
        throw new GatewayException("Cashfree answered $status: $reason", unreachable: $status >= 500 || $status === 429 || $status === 0);
    }

    /** Refused keys stop every payment. Staff hear of it once a day, and the payments page says it until the keys work again. */
    private function noteKeys(bool $isAccepted, string $mode): void
    {
        $isPresent = $this->account === null || $this->account === Integrations::cashfreeAccount();
        $place = $mode === 'production' ? 'live' : 'test';
        if ($isPresent && $isAccepted === ((Integrations::row('cashfree')['check']['ok'] ?? true) === false)) {
            Integrations::checked('cashfree', $isAccepted, $isAccepted ? "Cashfree accepts these $place keys." : self::refusal($place));
        }
        if (!$isAccepted) {
            Notifier::daily(
                'order',
                $isPresent ? 'Cashfree refuses the saved keys' : 'Cashfree refuses the keys of your earlier account',
                ($isPresent ? 'Customers cannot pay online' : 'Payments made with them cannot be checked or refunded') . ' until the right keys are saved. Payments that cannot be checked are looked at again for some days.',
                '/admin/settings/payments',
            );
        }
    }

    private static function refusal(string $place): string
    {
        return "Cashfree refuses these keys in $place mode. Copy both again from the same place: test keys work only in test mode, live keys only in live mode. If you allow only certain IP addresses at Cashfree, add the one of this server.";
    }

    private function address(string $mode): string
    {
        return $this->host ?? (Config::str('cashfree.api') ?: self::HOSTS[$mode]);
    }

    /** @return array<string, string> */
    private static function headers(array $keys): array
    {
        return ['x-client-id' => $keys['app_id'], 'x-client-secret' => $keys['secret_key'], 'x-api-version' => Config::str('cashfree.api_version')];
    }

    /** Nothing when every method is offered: Cashfree then shows whatever the account has. */
    private static function paymentMethods(): array
    {
        $chosen = array_intersect_key(self::METHODS, array_flip(Integrations::cashfree()['methods']));
        return $chosen === [] || count($chosen) === count(self::METHODS) ? [] : ['payment_methods' => implode(',', $chosen)];
    }

    /** The same text always gives the same UUID, so a repeated call is recognised by Cashfree. */
    private static function uuid(string $text): string
    {
        $hex = substr(hash('sha256', $text), 0, 32);
        $hex[12] = '4';
        $hex[16] = '8';
        return vsprintf('%s-%s-%s-%s-%s', [substr($hex, 0, 8), substr($hex, 8, 4), substr($hex, 12, 4), substr($hex, 16, 4), substr($hex, 20)]);
    }
}
