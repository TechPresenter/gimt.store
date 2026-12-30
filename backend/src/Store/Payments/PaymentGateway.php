<?php
declare(strict_types=1);

namespace Gimt\Store\Payments;

/** What the store needs from an online payment provider. Amounts are paise. Every method may throw GatewayException. */
interface PaymentGateway
{
    /**
     * Opens a payment session. The same id with the same data returns the same session.
     *
     * @param array{id: string, amount: int, currency: string, order_number: string, expires_at: string, customer_id: string, name: string, email: string, phone: string} $order
     * @return string the session id for the browser
     */
    public function createOrder(array $order): string;

    /**
     * The state of a payment session as the provider knows it.
     *
     * @return array{state: 'paid'|'pending'|'failed'|'open'|'closed', payment: ?array{payment_id: string, amount: int, currency: string, method: ?string, message: ?string, raw: array}}
     *         paid = "payment" is the successful one; failed = the last attempt failed but the session still works; closed = no more payments possible
     */
    public function status(string $id): array;

    /** @return array{id: ?string, status: 'pending'|'success'|'failed'} */
    public function refund(string $id, string $refundRef, int $amount, string $note): array;

    /** @return array{id: ?string, status: 'pending'|'success'|'failed'}|null null when the provider does not know the refund */
    public function refundStatus(string $id, string $refundRef): ?array;

    /** True when the notification was signed by the provider. */
    public function isSigned(string $rawBody, string $timestamp, string $signature): bool;
}
