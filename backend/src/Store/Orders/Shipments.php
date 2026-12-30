<?php
declare(strict_types=1);

namespace Gimt\Store\Orders;

use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderService;

/** What the state of a parcel means for its order. The same rules apply whether staff or the courier tell the state. */
final class Shipments
{
    public const STATUSES = ['packed', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'failed', 'returned'];
    private const ON_THE_WAY = ['shipped', 'out_for_delivery'];

    /** Can a parcel of this order still change? */
    public static function canChange(array $order): bool
    {
        return in_array($order['status'], self::ON_THE_WAY, true);
    }

    /**
     * Gives a shipment its new status and moves the order with it. Call inside a transaction, with an order that is locked
     * and canChange().
     *
     * "Out for delivery" and "delivered" are order statuses too. Couriers often report only the delivery itself.
     * After a failed attempt nothing happens yet. A parcel that comes back puts its order back to "packed". From there
     * a paid order can be sent again or cancelled, which returns the stock and asks for the refund. A cash order was
     * never paid, so it is cancelled at once.
     *
     * @param ?int $userId null = the courier says so
     */
    public static function move(array $order, int $shipmentId, string $status, ?int $userId): void
    {
        if ($status === 'delivered' && $order['status'] === 'shipped') {
            OrderService::transition($order['id'], 'out_for_delivery', null, $userId, notify: false);
        }
        if ($status === 'delivered' || ($status === 'out_for_delivery' && $order['status'] === 'shipped')) {
            OrderService::transition($order['id'], $status, null, $userId);
        }
        if ($status === 'returned') {
            Db::update('orders', ['status' => 'packed'], ['id' => $order['id']]);
            if ($order['payment_method'] === 'cod' && $order['payment_status'] === 'unpaid') {
                OrderService::transition($order['id'], 'cancelled', 'The parcel came back undelivered.', $userId);
            } else {
                OrderService::event($order['id'], 'packed', 'The parcel came back undelivered. We will contact you about sending it again or refunding it.', $userId);
            }
        }
        self::write($shipmentId, $status);
    }

    /** The order counted as shipped, but the parcel never left the shop: it can be sent again, a cash order too. Call as move(). */
    public static function takeBack(array $order, int $shipmentId, ?int $userId): void
    {
        Db::update('orders', ['status' => 'packed'], ['id' => $order['id']]);
        OrderService::event($order['id'], 'packed', 'The courier did not collect the parcel. We will send it with a new tracking number.', $userId);
        self::write($shipmentId, 'returned');
    }

    private static function write(int $shipmentId, string $status): void
    {
        Db::update('shipments', ['status' => $status, 'delivered_at' => $status === 'delivered' ? date('Y-m-d H:i:s') : null], ['id' => $shipmentId]);
    }
}
