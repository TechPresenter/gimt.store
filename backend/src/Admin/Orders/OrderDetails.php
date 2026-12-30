<?php
declare(strict_types=1);

namespace Gimt\Admin\Orders;

use Gimt\Admin\Customers\Spending;
use Gimt\Admin\Payments\PaymentRows;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\Format;
use Gimt\Support\Money;
use Gimt\Support\Settings;

/** AdminOrderDetail: the customer's view of the order plus what only staff see. */
final class OrderDetails
{
    /** Full orders row plus the customer's avatar, or 404. */
    public static function row(int $id): array
    {
        return Db::one('SELECT o.*, u.avatar FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = ?', [$id])
            ?? throw ApiException::notFound('This order does not exist.');
    }

    public static function build(int $id): array
    {
        $order = self::row($id);
        ['order_count' => $orderCount, 'total_spent' => $totalSpent] = Spending::of([$order['user_id']])[$order['user_id']];
        return [
            'id' => $id,
            'customer' => OrderRows::shape($order)['customer'] + ['order_count' => $orderCount, 'total_spent' => $totalSpent],
            'admin_note' => $order['admin_note'],
            'cancel_reason' => $order['cancel_reason'],
            'payments' => array_map(
                PaymentRows::payment(...),
                Db::all('SELECT ' . PaymentRows::PAYMENT_COLUMNS . ' FROM ' . PaymentRows::PAYMENT_FROM . ' WHERE pay.order_id = ? ORDER BY pay.id DESC', [$id]),
            ),
            'refunds' => array_map(
                PaymentRows::refund(...),
                Db::all('SELECT ' . PaymentRows::REFUND_COLUMNS . ' FROM ' . PaymentRows::REFUND_FROM . ' WHERE r.order_id = ? ORDER BY r.id DESC', [$id]),
            ),
            'next_statuses' => OrderService::nextStatuses($order),
            'sender' => Settings::dispatch(),
            'refundable_amount' => Money::rupees(PaymentService::refundable($id)),
            'timeline' => array_map(static fn (array $event): array => [
                'status' => $event['status'],
                'message' => $event['message'],
                'is_public' => (bool) $event['is_public'],
                'by' => $event['name'],
                'created_at' => Format::iso($event['created_at']),
            ], Db::all('SELECT e.*, u.name FROM order_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.order_id = ? ORDER BY e.id', [$id])),
        ] + OrderService::detail($id);
    }
}
