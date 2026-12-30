<?php
declare(strict_types=1);

namespace Gimt\Store\Checkout;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Store\Cart\CartService;
use Gimt\Store\Library\PaidFiles;
use Gimt\Store\Orders\OrderView;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\Counter;
use Gimt\Support\Hooks;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;
use Gimt\Support\Money;
use Gimt\Support\Notifier;
use Gimt\Support\Settings;
use Gimt\Support\Stock;
use Throwable;

/**
 * The life of an order after it is written. Every change locks the order row first, then (as needed) the payment,
 * the cart, the products, the coupon and the invoice counter: always in that order, so flows cannot deadlock.
 */
final class OrderService
{
    /** Set on orders the clock closed. Only these are reopened when the payment still arrives. */
    public const EXPIRED = 'The payment was not completed in time.';

    private const FLOW = [
        'placed' => 'processing',
        'processing' => 'packed',
        'packed' => 'shipped',
        'shipped' => 'out_for_delivery',
        'out_for_delivery' => 'delivered',
        'delivered' => 'returned',
    ];
    private const CUSTOMER_CAN_CANCEL = ['pending_payment', 'placed', 'processing'];
    private const ADMIN_CAN_CANCEL = [...self::CUSTOMER_CAN_CANCEL, 'packed'];
    private const EXPIRE_BATCH = 200;

    // ── Reading ─────────────────────────────────────────────

    /** OrderDetail in api.ts */
    public static function detail(int $orderId): array
    {
        return OrderView::detail(self::find($orderId));
    }

    /** InvoiceData in api.ts; not_found until the order has an invoice number. */
    public static function invoice(int $orderId): array
    {
        return OrderView::invoice(self::find($orderId));
    }

    /**
     * Where staff may move an order next.
     *
     * @param array $orderRow row of orders
     * @return list<string>
     */
    public static function nextStatuses(array $orderRow): array
    {
        $next = self::FLOW[$orderRow['status']] ?? null;
        if ($next === 'returned' && !$orderRow['has_physical']) {
            $next = null;
        }
        return [...($next === null ? [] : [$next]), ...(self::canCancel($orderRow, byAdmin: true) ? ['cancelled'] : [])];
    }

    public static function canCancel(array $orderRow, bool $byAdmin = false): bool
    {
        return in_array($orderRow['status'], $byAdmin ? self::ADMIN_CAN_CANCEL : self::CUSTOMER_CAN_CANCEL, true);
    }

    public static function canPay(array $orderRow): bool
    {
        return $orderRow['status'] === 'pending_payment' && $orderRow['payment_method'] === 'cashfree'
            && $orderRow['expires_at'] > date('Y-m-d H:i:s') && Settings::onlinePayment();
    }

    /** Why an order that waits for its payment cannot be paid. @return 'expired'|'unavailable'|null */
    public static function payProblem(array $orderRow): ?string
    {
        return match (true) {
            $orderRow['status'] !== 'pending_payment', self::canPay($orderRow) => null,
            $orderRow['expires_at'] > date('Y-m-d H:i:s') => 'unavailable',
            default => 'expired',
        };
    }

    // ── Moving along ────────────────────────────────────────

    /**
     * Moves an order one step. "processing" gives a COD order its invoice number, "delivered" marks it as paid.
     * "returned" does not touch the stock; ReturnService does, item by item.
     *
     * @throws ApiException conflict when the step is not allowed
     */
    public static function transition(int $orderId, string $to, ?string $message, ?int $userId, bool $notify = true): void
    {
        Db::tx(static function () use ($orderId, $to, $message, $userId, $notify): void {
            $order = self::lock($orderId);
            if ($to === 'cancelled') {
                self::assertCancellable($order, byAdmin: true);
                self::close($order, $message ?? 'Cancelled by the store.', $userId, $notify);
                return;
            }
            $order = self::move($order, $to, $message, $userId, $notify);
            if ($notify) {
                Mailer::queue($order['contact_email'], $order['contact_name'], MailTemplates::orderStatus($order, $to, $message));
            }
        });
    }

    /**
     * Records the parcel of a packed order and tells the customer.
     *
     * @param array{courier: string, tracking_number: string, tracking_url?: ?string, eta?: ?string} $shipment
     * @return int id of the shipment
     */
    public static function ship(int $orderId, array $shipment, ?int $userId): int
    {
        return Db::tx(static function () use ($orderId, $shipment, $userId): int {
            $order = self::move(self::lock($orderId), 'shipped', "Shipped with {$shipment['courier']}, tracking number {$shipment['tracking_number']}.", $userId);
            $row = [
                'order_id' => $orderId,
                'courier' => $shipment['courier'],
                'tracking_number' => $shipment['tracking_number'],
                'tracking_url' => $shipment['tracking_url'] ?? null,
                'eta' => $shipment['eta'] ?? null,
                'status' => 'shipped',
                'shipped_at' => date('Y-m-d H:i:s'),
            ];
            $row['id'] = Db::insert('shipments', $row);
            Mailer::queue($order['contact_email'], $order['contact_name'], MailTemplates::shipped($order, $row));
            Hooks::fire('order.shipped', $order, $row);
            return $row['id'];
        });
    }

    /**
     * Cancels before packing (customer) or before shipping (staff). Stock and coupon go back once; money that was
     * paid is reported to staff, who refund it.
     */
    public static function cancel(int $orderId, string $reason, ?int $userId, bool $byAdmin = false): void
    {
        Db::tx(static function () use ($orderId, $reason, $userId, $byAdmin): void {
            $order = self::lock($orderId);
            self::assertCancellable($order, $byAdmin);
            self::close($order, $reason, $userId, notify: true);
        });
    }

    /** Closes unpaid online orders whose time is up, and asks again about payments left open before. Returns how many were closed. Run by cron. */
    public static function expireUnpaid(): int
    {
        $count = 0;
        $askGateway = true;
        $due = "status = 'pending_payment' AND expires_at <= NOW()";
        foreach (Db::column("SELECT id FROM orders WHERE $due ORDER BY expires_at LIMIT " . self::EXPIRE_BATCH) as $orderId) {
            if ($askGateway) {
                try {
                    PaymentService::syncOrder($orderId);
                } catch (Throwable $e) {
                    // close() notes that this payment has to be asked about again.
                    Logger::warning('Cashfree not reachable while expiring orders', ['error' => $e->getMessage()]);
                    $askGateway = false;
                }
            }
            $count += Db::tx(static function () use ($orderId, $due): int {
                $order = Db::one("SELECT * FROM orders WHERE id = ? AND $due FOR UPDATE", [$orderId]);
                if ($order === null) {
                    return 0;
                }
                self::close($order, self::EXPIRED, null, notify: false);
                return 1;
            });
        }
        PaymentService::askAgain();
        return $count;
    }

    // ── Payment ─────────────────────────────────────────────

    /**
     * Records a successful payment and confirms the order. Safe to call any number of times, from any source.
     *
     * @param array{amount: int, currency: string, payment_id?: ?string, method?: ?string, raw?: ?array} $gatewayData amount in paise
     * @return bool true when this call confirmed the order; false when it was already done, refused, or needs a refund
     */
    public static function markPaid(int $orderId, int $paymentId, array $gatewayData): bool
    {
        return Db::tx(static function () use ($orderId, $paymentId, $gatewayData): bool {
            $order = self::lock($orderId);
            $payment = Db::one('SELECT * FROM payments WHERE id = ? AND order_id = ? FOR UPDATE', [$paymentId, $orderId])
                ?? throw ApiException::notFound('This payment does not exist.');
            if ($payment['gateway'] === 'cod') {
                throw ApiException::conflict('Cash is recorded when the order is delivered.');
            }
            if (in_array($payment['status'], ['success', 'refunded'], true)) {
                return false;
            }
            if ($gatewayData['amount'] !== Money::paise($payment['amount']) || strtoupper($gatewayData['currency']) !== $payment['currency']) {
                self::refusePayment($order, $payment, $gatewayData);
                return false;
            }
            Db::update('payments', [
                'status' => 'success',
                'gateway_payment_id' => $gatewayData['payment_id'] ?? null,
                'method' => $gatewayData['method'] ?? null,
                'error_message' => null,
                'raw' => $gatewayData['raw'] ?? null,
                'paid_at' => date('Y-m-d H:i:s'),
                'ask_at' => null,
            ], ['id' => $paymentId]);
            if (str_starts_with((string) $payment['account'], 'sandbox:')) {
                $order['is_test'] = 1;
                Db::update('orders', ['is_test' => true], ['id' => $orderId]);
            }

            $paid = 'Payment of ' . Money::format($gatewayData['amount']) . ' received';
            if (in_array($order['payment_status'], ['paid', 'partially_refunded', 'refunded'], true)) {
                self::needsRefund($order, "$paid a second time for the same order.", public: false);
                return false;
            }
            if ($order['status'] !== 'pending_payment' && !self::reopen($order)) {
                Db::update('orders', ['payment_status' => 'paid'], ['id' => $orderId]);
                self::needsRefund($order, "$paid after the order was closed. We will refund it.", public: true);
                return false;
            }
            self::confirm($order, "$paid. Your order is confirmed.");
            return true;
        });
    }

    /**
     * What happens once an order counts: COD at placement, online when paid. Call inside a transaction with the order row locked.
     */
    public static function confirm(array $order, string $message): void
    {
        $id = $order['id'];
        $isCod = $order['payment_method'] === 'cod';
        $now = date('Y-m-d H:i:s');
        $items = Db::all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', [$id]);
        $quantities = self::quantities($items);

        CartService::removeOrdered($order['user_id'], $quantities, $order['coupon_code']);
        Stock::lock(array_keys($quantities));
        foreach ($quantities as $productId => $qty) {
            Db::exec('UPDATE products SET sold_count = sold_count + ?, updated_at = updated_at WHERE id = ?', [$qty, $productId]);
        }
        Coupons::redeem($order);

        $digital = $isCod ? [] : array_values(array_filter($items, static fn (array $item): bool => $item['type'] === 'digital' && $item['product_id'] !== null));
        foreach ($digital as $item) {
            Db::insert('digital_entitlements', [
                'user_id' => $order['user_id'],
                'product_id' => $item['product_id'],
                'order_id' => $id,
                'order_item_id' => $item['id'],
                'max_downloads' => PaidFiles::limit(PaidFiles::count($item['product_id'])),
            ]);
        }
        Db::update('orders', [
            'status' => $order['has_physical'] ? 'placed' : 'delivered',
            'payment_status' => $isCod ? 'unpaid' : 'paid',
            'invoice_number' => $isCod ? null : $order['invoice_number'] ?? self::invoiceNumber($order),
            'placed_at' => $now,
            'delivered_at' => $order['has_physical'] ? null : $now,
            'expires_at' => null,
        ], ['id' => $id]);
        self::event($id, 'placed', $message);
        if (!$order['has_physical']) {
            self::event($id, 'delivered', 'Your files are ready in your digital library.');
        }
        self::announce(self::find($id), $items, array_column($digital, 'name'));
    }

    /** Adds a line to the order's history. $public = the customer sees it. */
    public static function event(int $orderId, string $status, ?string $message, ?int $userId = null, bool $public = true): void
    {
        Db::insert('order_events', [
            'order_id' => $orderId,
            'status' => $status,
            'message' => $message === null ? null : mb_substr($message, 0, 300),
            'is_public' => $public,
            'user_id' => $userId,
        ]);
    }

    // ── Internals ───────────────────────────────────────────

    /** Invoice numbers have no gaps, so an order paid with test money does not use one up. */
    private static function invoiceNumber(array $order): string
    {
        return $order['is_test'] ? "TEST-{$order['order_number']}" : Counter::invoiceNumber();
    }

    private static function find(int $orderId): array
    {
        return Db::one('SELECT * FROM orders WHERE id = ?', [$orderId]) ?? throw ApiException::notFound('This order does not exist.');
    }

    /** For other order services too: locks the row until the transaction ends. */
    public static function lock(int $orderId): array
    {
        return Db::one('SELECT * FROM orders WHERE id = ? FOR UPDATE', [$orderId]) ?? throw ApiException::notFound('This order does not exist.');
    }

    private static function move(array $order, string $to, ?string $message, ?int $userId, bool $notify = true): array
    {
        if ($to === 'cancelled' || !in_array($to, self::nextStatuses($order), true)) {
            throw ApiException::conflict("Order {$order['order_number']} is " . self::words($order['status']) . ' and cannot be moved to ' . self::words($to) . '.');
        }
        $isCod = $order['payment_method'] === 'cod';
        $now = date('Y-m-d H:i:s');
        $changes = ['status' => $to];
        if ($to === 'processing' && $order['invoice_number'] === null) {
            $changes['invoice_number'] = self::invoiceNumber($order);
        }
        if ($to === 'delivered') {
            $changes['delivered_at'] = $now;
            Db::exec("UPDATE shipments SET status = 'delivered', delivered_at = ? WHERE order_id = ? AND status NOT IN ('delivered', 'returned')", [$now, $order['id']]);
            if ($isCod) {
                $changes['payment_status'] = 'paid';
                Db::exec("UPDATE payments SET status = 'success', paid_at = ? WHERE order_id = ? AND gateway = 'cod' AND status = 'pending'", [$now, $order['id']]);
            }
        }
        if ($to === 'out_for_delivery') {
            Db::exec("UPDATE shipments SET status = 'out_for_delivery' WHERE order_id = ? AND status IN ('packed', 'shipped', 'in_transit', 'failed')", [$order['id']]);
        }
        Db::update('orders', $changes, ['id' => $order['id']]);
        self::event($order['id'], $to, $message, $userId);
        Hooks::fire('order.status', $changes + $order, $order['status'], $to, $notify);
        return $changes + $order;
    }

    private static function assertCancellable(array $order, bool $byAdmin): void
    {
        if (!self::canCancel($order, $byAdmin)) {
            throw ApiException::conflict($order['status'] === 'cancelled'
                ? 'This order is already cancelled.'
                : 'This order is ' . self::words($order['status']) . ' and can no longer be cancelled.');
        }
    }

    /** Cancels a locked order whatever its status; the callers have checked that. */
    private static function close(array $order, string $reason, ?int $userId, bool $notify): void
    {
        $id = $order['id'];
        $quantities = self::quantities(Db::all('SELECT product_id, qty FROM order_items WHERE order_id = ?', [$id]));
        Stock::lock(array_keys($quantities));
        if (!$order['stock_released']) {
            Stock::release($quantities, $id, 'cancel', null, $userId);
        }
        if ($order['placed_at'] !== null) {
            foreach ($quantities as $productId => $qty) {
                Db::exec('UPDATE products SET sold_count = GREATEST(sold_count, ?) - ?, updated_at = updated_at WHERE id = ?', [$qty, $qty, $productId]);
            }
        }
        Coupons::release($id);
        $downloads = (int) Db::value('SELECT SUM(download_count) FROM digital_entitlements WHERE order_id = ?', [$id]);
        Db::exec('UPDATE digital_entitlements SET revoked_at = NOW() WHERE order_id = ? AND revoked_at IS NULL', [$id]);
        // Somebody may have paid without the shop knowing: cron asks until the gateway has a final answer.
        Db::exec("UPDATE payments SET ask_at = NOW() WHERE order_id = ? AND gateway = 'cashfree' AND payment_session_id IS NOT NULL AND status IN ('created', 'pending', 'failed')", [$id]);
        Db::exec("UPDATE payments SET status = 'expired' WHERE order_id = ? AND status IN ('created', 'pending')", [$id]);
        $changes = [
            'status' => 'cancelled',
            'stock_released' => true,
            'cancelled_at' => date('Y-m-d H:i:s'),
            'cancel_reason' => mb_substr($reason, 0, 255),
            'expires_at' => null,
        ];
        Db::update('orders', $changes, ['id' => $id]);
        self::event($id, 'cancelled', $reason, $userId);
        if (PaymentService::refundable($id) > 0) {
            self::needsRefund($order, 'We will refund ' . Money::format(PaymentService::refundable($id)) . ' for this order.', public: true, note: $downloads > 0 ? "Its e-books were downloaded $downloads times." : null);
        }
        if ($notify) {
            Mailer::queue($order['contact_email'], $order['contact_name'], MailTemplates::orderStatus($changes + $order, 'cancelled', $reason));
        }
        Hooks::fire('order.status', $changes + $order, $order['status'], 'cancelled', $notify);
    }

    /** Takes the stock again for an order that ran out of time just before its payment arrived. */
    private static function reopen(array $order): bool
    {
        if ($order['status'] !== 'cancelled' || $order['cancel_reason'] !== self::EXPIRED) {
            return false;
        }
        CartService::ofUser($order['user_id'], lock: true);
        try {
            $items = Db::all('SELECT product_id, qty FROM order_items WHERE order_id = ?', [$order['id']]);
            if (in_array(null, array_column($items, 'product_id'), true)) {
                return false;
            }
            Stock::reserve(self::quantities($items), $order['id']);
        } catch (ApiException) {
            return false;
        }
        Db::update('orders', ['stock_released' => false, 'cancelled_at' => null, 'cancel_reason' => null], ['id' => $order['id']]);
        return true;
    }

    /** A payment that does not match is left open, reported once and never confirms the order. */
    private static function refusePayment(array $order, array $payment, array $data): void
    {
        $problem = 'Payment refused: expected ' . Money::format(Money::paise($payment['amount'])) . " {$payment['currency']}, the gateway reports " . Money::format($data['amount']) . " {$data['currency']}.";
        if ($payment['error_message'] === $problem) {
            return;
        }
        Db::update('payments', ['error_message' => $problem, 'gateway_payment_id' => $data['payment_id'] ?? null], ['id' => $payment['id']]);
        self::event($order['id'], 'payment_mismatch', $problem, public: false);
        Notifier::add('order', "Check the payment of {$order['order_number']}", $problem, "/admin/orders/{$order['id']}");
        Logger::error('Payment amount or currency does not match', ['order' => $order['order_number'], 'payment' => $payment['id']]);
    }

    private static function needsRefund(array $order, string $message, bool $public, ?string $note = null): void
    {
        self::event($order['id'], 'refund_due', $message, public: $public);
        Notifier::add('order', "Refund needed for {$order['order_number']}", $message . ($note === null ? '' : " $note"), "/admin/orders/{$order['id']}");
    }

    /** @param list<string> $titles e-books that are ready */
    private static function announce(array $order, array $items, array $titles): void
    {
        $send = static fn (array $mail): int => Mailer::queue($order['contact_email'], $order['contact_name'], $mail);
        if ($order['has_physical']) {
            $send(MailTemplates::orderPlaced($order, $items));
        }
        $isPaidOnline = $order['payment_status'] === 'paid' && Money::paise($order['grand_total']) > 0;
        if ($isPaidOnline) {
            $send(MailTemplates::paymentReceived($order));
        }
        if ($titles !== []) {
            $send(MailTemplates::ebookReady($order, $titles));
        }
        Hooks::fire('order.placed', $order, $items);
        if ($isPaidOnline) {
            Hooks::fire('order.paid', $order);
        }
        if ($titles !== []) {
            Hooks::fire('ebook.ready', $order, $titles);
        }
        $total = Money::format(Money::paise($order['grand_total']));
        $method = $order['payment_method'] === 'cod' ? 'Cash on delivery' : ($order['is_test'] ? 'Paid in test mode, no real money' : 'Paid online');
        Notifier::add('order', "New order {$order['order_number']}", implode(' · ', array_filter([$total, $method, $order['ship_city']])), "/admin/orders/{$order['id']}");
        $staff = Settings::get('order_alert_email');
        if ($staff !== '') {
            Mailer::queue($staff, null, MailTemplates::staffAlert("New order {$order['order_number']}", [
                'Customer' => $order['contact_name'],
                'Total' => "$total ($method)",
                'Items' => (string) $order['item_count'],
                'City' => (string) $order['ship_city'],
            ], "/admin/orders/{$order['id']}"));
        }
    }

    /** @return array<int, int> product id => qty; deleted products are left out */
    private static function quantities(array $items): array
    {
        $quantities = [];
        foreach ($items as $item) {
            if ($item['product_id'] !== null) {
                $quantities[$item['product_id']] = ($quantities[$item['product_id']] ?? 0) + $item['qty'];
            }
        }
        return $quantities;
    }

    private static function words(string $status): string
    {
        return str_replace('_', ' ', $status);
    }
}
