<?php
declare(strict_types=1);

namespace Gimt\Store\Payments;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Orders\ReturnService;
use Gimt\Support\Hooks;
use Gimt\Support\Integrations;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;
use Gimt\Support\Money;
use Gimt\Support\Notifier;
use Gimt\Support\Settings;
use Throwable;

/**
 * Online payments and refunds. The gateway is only called outside transactions; what it answers is then recorded
 * under the order's row lock, so a webhook and a browser returning at the same moment cannot both act on it.
 */
final class PaymentService
{
    /** Cashfree needs some time to pay, even when a customer returns to an order that is about to expire. */
    private const MIN_SESSION = 900;
    private const SYNC_LIMIT = 5;
    /** Minutes until the payment of a closed order is asked about again: it is still open, or there was no answer. */
    private const ASK_OPEN = 15;
    private const ASK_FAILED = 5;
    /** After so many days staff have to look. */
    private const ASK_DAYS = 3;
    private const ASK_BATCH = 50;
    /** While Cashfree is down every question takes long: the others wait for the next run. */
    private const MAX_FAILURES = 2;

    private static ?PaymentGateway $fake = null;

    /** @param ?string $account payments.account: a payment is only known to the account it was opened with */
    public static function gateway(?string $account = null): PaymentGateway
    {
        return self::$fake ?? new CashfreeGateway(account: $account);
    }

    /** Swaps the gateway for a fake (tests); null brings the real one back. */
    public static function useGateway(?PaymentGateway $gateway): void
    {
        self::$fake = $gateway;
    }

    // ── Paying ──────────────────────────────────────────────

    /** PaymentStart in api.ts, for a new order or another try. A session that still works is reused. */
    public static function start(int $orderId): array
    {
        if (!Settings::onlinePayment()) {
            throw ApiException::conflict('Online payment is not available right now. Please contact support to complete this order.');
        }
        self::checkOtherAccounts($orderId);
        for ($try = 1; $try <= 2; $try++) {
            [$order, $payment] = self::openAttempt($orderId);
            $amount = Money::paise($payment['amount']);
            if ($payment['gateway'] === 'simulator') {
                return ['gateway' => 'simulator', 'mode' => 'simulator', 'payment_session_id' => null, 'amount' => Money::rupees($amount)];
            }
            $session = $payment['payment_session_id'];
            if ($session === null) {
                $session = self::createSession($order, $payment);
            } else {
                $state = self::state($payment);
                if (in_array($state['state'], ['paid', 'closed'], true)) {
                    self::record($payment, $state);
                }
                if ($state['state'] === 'paid') {
                    throw ApiException::conflict('This order is already paid.');
                }
                if ($state['state'] === 'closed') {
                    continue;
                }
            }
            return ['gateway' => 'cashfree', 'mode' => CashfreeGateway::mode(), 'payment_session_id' => $session, 'amount' => Money::rupees($amount)];
        }
        throw ApiException::payment();
    }

    /** Asks the gateway about an order's open payments and returns the order's payment_status. */
    public static function syncOrder(int $orderId): string
    {
        $payments = Db::column(
            "SELECT p.id FROM payments p JOIN orders o ON o.id = p.order_id
             WHERE p.order_id = ? AND (p.status IN ('created', 'pending', 'failed') OR (p.status = 'expired' AND o.status = 'cancelled'))
             ORDER BY p.id DESC LIMIT " . self::SYNC_LIMIT,
            [$orderId],
        );
        foreach ($payments as $paymentId) {
            self::syncPayment($paymentId);
        }
        return Db::value('SELECT payment_status FROM orders WHERE id = ?', [$orderId]) ?? throw ApiException::notFound('This order does not exist.');
    }

    /** Asks the gateway about one payment and its unfinished refunds. Returns the payment's status. */
    public static function syncPayment(int $paymentId): string
    {
        $payment = Db::one('SELECT * FROM payments WHERE id = ?', [$paymentId]) ?? throw ApiException::notFound('This payment does not exist.');
        if (self::canAsk($payment)) {
            if (in_array($payment['status'], ['success', 'refunded'], true)) {
                self::syncRefunds($payment);
            } else {
                self::record($payment, self::state($payment));
            }
        }
        return Db::value('SELECT status FROM payments WHERE id = ?', [$paymentId]);
    }

    /**
     * Asks again about payments of orders that were closed before the gateway gave a final answer: the money may have
     * arrived all the same. After some days staff look it up themselves. Run by cron.
     */
    public static function askAgain(): void
    {
        $failures = 0;
        $due = Db::all('SELECT p.*, o.order_number FROM payments p JOIN orders o ON o.id = p.order_id WHERE p.ask_at <= NOW() ORDER BY p.ask_at, p.id LIMIT ' . self::ASK_BATCH);
        foreach ($due as $payment) {
            $isFinal = false;
            $wait = self::ASK_OPEN;
            try {
                $status = self::canAsk($payment) ? self::state($payment) : ['state' => 'unknown'];
                if ($status['state'] === 'paid') {
                    self::record($payment, $status);
                }
                $isFinal = in_array($status['state'], ['paid', 'closed'], true);
            } catch (Throwable $e) {
                Logger::warning('Payment of a closed order not checked', ['payment' => $payment['id'], 'error' => $e->getMessage()]);
                $wait = self::ASK_FAILED;
                $failures++;
            }
            $isOver = strtotime($payment['created_at']) < time() - self::ASK_DAYS * 86400;
            Db::update('payments', ['ask_at' => $isFinal || $isOver ? null : date('Y-m-d H:i:s', time() + $wait * 60)], ['id' => $payment['id']]);
            if ($isOver && !$isFinal) {
                Notifier::add('order', "Check the payment of {$payment['order_number']}", "The order was closed as unpaid, but Cashfree gave no final answer. Look up {$payment['gateway_order_id']} in the Cashfree dashboard.", "/admin/orders/{$payment['order_id']}");
            }
            if ($failures >= self::MAX_FAILURES) {
                break;
            }
        }
    }

    /** Finishes gateway refunds whose answer never came. Returns how many payments were asked about. */
    public static function syncPendingRefunds(): int
    {
        $payments = Db::all(
            "SELECT DISTINCT p.*, o.order_number FROM refunds r JOIN payments p ON p.id = r.payment_id JOIN orders o ON o.id = p.order_id
             WHERE r.status = 'pending' AND r.mode = 'gateway' AND r.created_at < NOW() - INTERVAL 10 MINUTE ORDER BY p.id LIMIT 50",
        );
        foreach ($payments as $payment) {
            if ($payment['gateway'] === 'cashfree' && !self::canAsk($payment)) {
                Notifier::daily('order', "The refund for {$payment['order_number']} cannot be checked", 'It was started with Cashfree keys that are no longer saved. Save them again, or look the refund up in the Cashfree dashboard.', "/admin/orders/{$payment['order_id']}");
                continue;
            }
            try {
                self::syncPayment($payment['id']);
            } catch (Throwable $e) {
                Logger::exception($e, ['payment' => $payment['id']]);
            }
        }
        return count($payments);
    }

    /**
     * Writes down what the gateway says about a payment.
     *
     * @param array{state: string, payment: ?array} $status PaymentGateway::status()
     */
    public static function record(array $payment, array $status): void
    {
        if ($status['state'] === 'paid') {
            OrderService::markPaid($payment['order_id'], $payment['id'], $status['payment']);
            return;
        }
        Db::tx(static function () use ($payment, $status): void {
            $order = OrderService::lock($payment['order_id']);
            $current = Db::one('SELECT status, gateway_payment_id FROM payments WHERE id = ? FOR UPDATE', [$payment['id']]);
            $new = ['failed' => 'failed', 'closed' => 'expired', 'pending' => 'pending', 'open' => 'created'][$status['state']];
            $attempt = $new === 'failed' ? $status['payment']['payment_id'] : $current['gateway_payment_id'];
            // After "try again" the gateway still lists the earlier failure until the customer pays.
            $isOldFailure = $new === 'failed' && $attempt === $current['gateway_payment_id'];
            if ($isOldFailure || in_array($current['status'], ['success', 'refunded', 'expired', $new], true)) {
                return;
            }
            $message = $new === 'failed' ? $status['payment']['message'] : null;
            Db::update('payments', ['status' => $new, 'error_message' => $message, 'gateway_payment_id' => $attempt], ['id' => $payment['id']]);
            if ($order['status'] === 'pending_payment') {
                Db::update('orders', ['payment_status' => $new === 'failed' ? 'failed' : 'unpaid'], ['id' => $order['id']]);
            }
            if ($new === 'failed') {
                OrderService::event($order['id'], 'payment_failed', 'The payment did not go through.' . ($message === null ? '' : " $message"));
            }
        });
    }

    /** Local development without Cashfree: plays the customer paying, or failing to. */
    public static function simulate(array $order, string $outcome): void
    {
        if (!OrderService::canPay($order)) {
            return;
        }
        [, $payment] = self::openAttempt($order['id']);
        $data = [
            'payment_id' => 'SIM' . strtoupper(bin2hex(random_bytes(6))),
            'amount' => Money::paise($payment['amount']),
            'currency' => $payment['currency'],
            'method' => 'simulator',
            'message' => 'Simulated failure.',
        ];
        self::record($payment, ['state' => $outcome === 'success' ? 'paid' : 'failed', 'payment' => $data]);
    }

    // ── Refunds ─────────────────────────────────────────────

    /** What can still be refunded, in paise: successful payments minus finished and running refunds. */
    public static function refundable(int $orderId): int
    {
        return self::paid($orderId) - self::refunded($orderId, "'pending', 'success'");
    }

    /**
     * Gives money back: through the gateway to the original payment method, or recorded by hand ("manual": cash, UPI, bank transfer).
     *
     * @param 'gateway'|'manual' $mode
     * @param ?int $returnId the return this pays for; it is complete as soon as the money has gone back
     * @return int refund id; a gateway refund may still be pending
     */
    public static function refund(int $orderId, int $amountPaise, string $reason, string $mode, ?int $userId, ?int $returnId = null): int
    {
        $isGateway = $mode === 'gateway';
        [$refundId, $simulated] = Db::tx(static function () use ($orderId, $amountPaise, $reason, $isGateway, $userId, $returnId): array {
            $order = OrderService::lock($orderId);
            if ($returnId !== null) {
                ReturnService::assertRefundable($returnId, $orderId);
            }
            $limit = self::refundable($orderId);
            if ($amountPaise < 1 || $amountPaise > $limit) {
                $message = $limit > 0 ? 'Enter an amount up to ' . Money::format($limit) . '.' : 'Nothing is left to refund on this order.';
                throw ApiException::validation(['amount' => $message], $message);
            }
            $payment = $isGateway ? self::refundSource($orderId, $amountPaise) : null;
            $number = 1 + Db::value('SELECT COUNT(*) FROM refunds WHERE order_id = ?', [$orderId]);
            $id = Db::insert('refunds', [
                'order_id' => $orderId,
                'payment_id' => $payment['id'] ?? null,
                'return_id' => $returnId,
                'refund_ref' => "{$order['order_number']}R$number",
                'amount' => Money::decimal($amountPaise),
                'reason' => mb_substr($reason, 0, 255),
                'mode' => $isGateway ? 'gateway' : 'manual',
                'user_id' => $userId,
            ]);
            if ($isGateway) {
                OrderService::event($orderId, 'refund_started', 'Refund of ' . Money::format($amountPaise) . ' started.', $userId);
            }
            return [$id, $payment !== null && $payment['gateway'] === 'simulator'];
        });
        if (!$isGateway || $simulated) {
            self::settleRefund($refundId, ['id' => null, 'status' => 'success']);
        } else {
            self::sendRefund($refundId);
        }
        return $refundId;
    }

    /**
     * Records a refund that was made in the dashboard of the gateway, or the shop would still send the goods and offer
     * the same money again. What does not fit the order is left to staff.
     *
     * @param array{id: ?string, status: 'pending'|'success'|'failed'} $result what the gateway says about it
     */
    public static function recordOutside(array $payment, string $reference, int $amountPaise, array $result): void
    {
        $refundId = Db::tx(static function () use ($payment, $reference, $amountPaise): ?int {
            $order = OrderService::lock($payment['order_id']);
            $amount = Money::format($amountPaise);
            $title = "Refund made at Cashfree: {$order['order_number']}";
            $link = "/admin/orders/{$order['id']}";
            if ($amountPaise < 1 || $amountPaise > self::refundable($order['id']) || Db::value('SELECT 1 FROM refunds WHERE refund_ref = ?', [$reference]) !== null) {
                Notifier::add('order', $title, "$amount went back to the customer, but this does not match the refunds of the order. Please compare it with the Cashfree dashboard.", $link);
                return null;
            }
            $id = Db::insert('refunds', ['order_id' => $order['id'], 'payment_id' => $payment['id'], 'refund_ref' => $reference, 'amount' => Money::decimal($amountPaise), 'reason' => 'Refunded by the store']);
            OrderService::event($order['id'], 'refund_started', "Refund of $amount started.");
            Notifier::add('order', $title, "$amount is now recorded with the order. Cancel the order if nothing should be sent any more.", $link);
            return $id;
        });
        if ($refundId !== null) {
            self::settleRefund($refundId, $result);
        }
    }

    /**
     * Records the outcome of a pending refund, once. A full refund ends access to the order's e-books.
     *
     * @param array{id: ?string, status: 'pending'|'success'|'failed'} $result
     */
    public static function settleRefund(int $refundId, array $result): void
    {
        Db::tx(static function () use ($refundId, $result): void {
            $orderId = Db::value('SELECT order_id FROM refunds WHERE id = ?', [$refundId]);
            $order = OrderService::lock($orderId);
            $refund = Db::one('SELECT * FROM refunds WHERE id = ? FOR UPDATE', [$refundId]);
            if ($refund['status'] !== 'pending') {
                return;
            }
            Db::update('refunds', ['status' => $result['status'], 'gateway_refund_id' => $result['id'] ?? $refund['gateway_refund_id']], ['id' => $refundId]);
            $amount = Money::format(Money::paise($refund['amount']));
            if ($result['status'] === 'failed') {
                OrderService::event($orderId, 'refund_failed', "Refund {$refund['refund_ref']} of $amount failed.", public: false);
                Notifier::add('order', "Refund failed for {$order['order_number']}", "$amount was not refunded. Please try again.", "/admin/orders/$orderId");
            }
            if ($result['status'] !== 'success') {
                return;
            }
            $kept = self::paid($orderId) - self::refunded($orderId, "'success'");
            $total = Money::paise($order['grand_total']);
            $changes = [
                // The reports subtract this from the sale. Returning a double payment does not reduce the sale.
                'refunded_total' => Money::decimal(max(0, $total - $kept)),
                'payment_status' => match (true) {
                    $kept <= 0 => 'refunded',
                    $kept >= $total => 'paid',
                    default => 'partially_refunded',
                },
            ];
            Db::update('orders', $changes, ['id' => $orderId]);
            Db::exec(
                "UPDATE payments p SET p.status = 'refunded' WHERE p.order_id = ? AND p.status = 'success'
                 AND (? <= 0 OR p.amount <= (SELECT COALESCE(SUM(r.amount), 0) FROM refunds r WHERE r.payment_id = p.id AND r.status = 'success'))",
                [$orderId, $kept],
            );
            if ($kept <= 0) {
                Db::exec('UPDATE digital_entitlements SET revoked_at = NOW() WHERE order_id = ? AND revoked_at IS NULL', [$orderId]);
            }
            OrderService::event($orderId, 'refund_completed', "$amount refunded.", $refund['user_id']);
            if ($refund['return_id'] !== null) {
                ReturnService::complete($refund['return_id'], $refund['user_id']);
            }
            Mailer::queue($order['contact_email'], $order['contact_name'], MailTemplates::refund($order, $refund['amount'], $refund['reason']));
            Hooks::fire('order.refunded', $changes + $order, ['status' => 'success'] + $refund);
        });
    }

    // ── Internals ───────────────────────────────────────────

    /**
     * The keys were changed after the customer began to pay. That payment may have gone through, so nobody is asked for
     * the money a second time before its own account has answered; if it is still open, cron keeps an eye on it.
     */
    private static function checkOtherAccounts(int $orderId): void
    {
        $others = Db::column(
            "SELECT id FROM payments WHERE order_id = ? AND gateway = 'cashfree' AND payment_session_id IS NOT NULL AND status IN ('created', 'pending', 'failed') AND account <> ?",
            [$orderId, Integrations::cashfreeAccount()],
        );
        foreach ($others as $paymentId) {
            if (self::syncPayment($paymentId) === 'success') {
                throw ApiException::conflict('This order is already paid.');
            }
            Db::update('payments', ['ask_at' => date('Y-m-d H:i:s')], ['id' => $paymentId]);
        }
    }

    /** The order's usable payment attempt, or a new one. @return array{array, array} order and payment rows */
    private static function openAttempt(int $orderId): array
    {
        return Db::tx(static function () use ($orderId): array {
            $order = OrderService::lock($orderId);
            if (!OrderService::canPay($order)) {
                throw ApiException::conflict(in_array($order['payment_status'], ['unpaid', 'failed'], true)
                    ? 'This order can no longer be paid. Please place a new order.'
                    : 'This order is already paid.');
            }
            Db::update('orders', ['payment_status' => 'unpaid'], ['id' => $orderId]);
            $gateway = Settings::cashfreeActive() ? 'cashfree' : 'simulator';
            $account = $gateway === 'cashfree' ? Integrations::cashfreeAccount() : null;
            $payment = Db::one(
                "SELECT * FROM payments WHERE order_id = ? AND gateway = ? AND (account IS NULL OR account = ?) AND status IN ('created', 'pending', 'failed')
                   AND (payment_session_id IS NOT NULL OR status = 'created' OR gateway = 'simulator')
                 ORDER BY id DESC LIMIT 1",
                [$orderId, $gateway, $account],
            );
            if ($payment === null) {
                $attempt = 1 + Db::value("SELECT COUNT(*) FROM payments WHERE order_id = ? AND gateway <> 'cod'", [$orderId]);
                $id = Db::insert('payments', [
                    'order_id' => $orderId,
                    'gateway' => $gateway,
                    'account' => $account,
                    'gateway_order_id' => "{$order['order_number']}-$attempt",
                    'amount' => $order['grand_total'],
                    'status' => 'created',
                ]);
                $payment = Db::one('SELECT * FROM payments WHERE id = ?', [$id]);
            } elseif ($payment['status'] === 'failed') {
                Db::update('payments', ['status' => 'created', 'error_message' => null], ['id' => $payment['id']]);
            }
            return [$order, $payment];
        });
    }

    private static function createSession(array $order, array $payment): string
    {
        // Only stored values: a repeated call must send exactly the same body.
        $expires = max(strtotime($order['expires_at']), strtotime($payment['created_at']) + self::MIN_SESSION);
        try {
            $session = self::gateway($payment['account'])->createOrder([
                'id' => $payment['gateway_order_id'],
                'amount' => Money::paise($payment['amount']),
                'currency' => $payment['currency'],
                'order_number' => $order['order_number'],
                'expires_at' => date(DATE_ATOM, $expires),
                'customer_id' => "customer{$order['user_id']}",
                'name' => $order['contact_name'],
                'email' => $order['contact_email'],
                'phone' => $order['contact_phone'],
            ]);
        } catch (GatewayException $e) {
            if (!$e->unreachable) {
                Db::exec("UPDATE payments SET status = 'failed', error_message = ? WHERE id = ? AND status = 'created'", [mb_substr($e->getMessage(), 0, 300), $payment['id']]);
            }
            throw self::trouble($e);
        }
        Db::update('payments', ['payment_session_id' => $session], ['id' => $payment['id']]);
        return $session;
    }

    /** Has the gateway a session for this payment, and does the shop still have the keys to ask about it? */
    private static function canAsk(array $payment): bool
    {
        return $payment['gateway'] === 'cashfree' && $payment['payment_session_id'] !== null && Integrations::cashfreeKeys($payment['account']) !== null;
    }

    /** PaymentGateway::status() of a payment. */
    private static function state(array $payment): array
    {
        return self::ask($payment, static fn (PaymentGateway $gateway): array => $gateway->status($payment['gateway_order_id']));
    }

    /** Turns gateway trouble into an answer for the customer. */
    private static function ask(array $payment, callable $question): mixed
    {
        try {
            return $question(self::gateway($payment['account']));
        } catch (GatewayException $e) {
            throw self::trouble($e);
        }
    }

    private static function trouble(GatewayException $e): ApiException
    {
        Logger::warning('Payment gateway trouble', ['error' => $e->getMessage(), 'unreachable' => $e->unreachable]);
        return ApiException::payment();
    }

    private static function sendRefund(int $refundId): void
    {
        $refund = Db::one('SELECT r.*, p.gateway_order_id, p.account FROM refunds r JOIN payments p ON p.id = r.payment_id WHERE r.id = ?', [$refundId]);
        try {
            $result = self::gateway($refund['account'])->refund($refund['gateway_order_id'], $refund['refund_ref'], Money::paise($refund['amount']), $refund['reason'] ?? 'Refund');
        } catch (GatewayException $e) {
            if ($e->unreachable) {
                // Cashfree may have accepted it. It stays pending until a webhook or "sync" settles it.
                Logger::warning('Refund not confirmed yet', ['refund' => $refund['refund_ref'], 'error' => $e->getMessage()]);
                return;
            }
            self::settleRefund($refundId, ['id' => null, 'status' => 'failed']);
            throw ApiException::payment('Cashfree refused this refund. Please check the payment in the Cashfree dashboard.');
        }
        self::settleRefund($refundId, $result);
    }

    private static function syncRefunds(array $payment): void
    {
        foreach (Db::all("SELECT id, refund_ref FROM refunds WHERE payment_id = ? AND status = 'pending' AND mode = 'gateway'", [$payment['id']]) as $refund) {
            $result = self::ask($payment, static fn (PaymentGateway $gateway): ?array => $gateway->refundStatus($payment['gateway_order_id'], $refund['refund_ref']));
            // Unknown to Cashfree: the first request never arrived, so send it again under the same reference.
            $result === null ? self::sendRefund($refund['id']) : self::settleRefund($refund['id'], $result);
        }
    }

    /** The online payment that can carry a refund of this size. */
    private static function refundSource(int $orderId, int $amount): array
    {
        $payments = Db::all(
            "SELECT p.*, p.amount - (SELECT COALESCE(SUM(r.amount), 0) FROM refunds r WHERE r.payment_id = p.id AND r.status <> 'failed') AS left_over
             FROM payments p WHERE p.order_id = ? AND p.gateway <> 'cod' AND p.status = 'success' ORDER BY p.id DESC",
            [$orderId],
        );
        foreach ($payments as $payment) {
            if (Money::paise($payment['left_over']) >= $amount) {
                if ($payment['gateway'] === 'simulator' ? Settings::paymentSimulator() : Integrations::cashfreeKeys($payment['account']) !== null) {
                    return $payment;
                }
                throw ApiException::conflict(Settings::cashfreeConfigured()
                    ? 'This payment was made with other Cashfree keys, which are no longer saved. Refund it in the dashboard of that account, or by hand, and record it as manual.'
                    : 'The payment gateway is not set up, so this refund can only be recorded as manual.');
            }
        }
        throw ApiException::conflict($payments === []
            ? 'This order was not paid online. Pay the customer back and record the refund as manual.'
            : 'No single online payment covers this amount. Refund a smaller amount, or record it as manual.');
    }

    private static function paid(int $orderId): int
    {
        return Money::paise(Db::value("SELECT SUM(amount) FROM payments WHERE order_id = ? AND status IN ('success', 'refunded')", [$orderId]));
    }

    private static function refunded(int $orderId, string $statuses): int
    {
        return Money::paise(Db::value("SELECT SUM(amount) FROM refunds WHERE order_id = ? AND status IN ($statuses)", [$orderId]));
    }
}
