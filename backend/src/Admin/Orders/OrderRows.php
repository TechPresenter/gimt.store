<?php
declare(strict_types=1);

namespace Gimt\Admin\Orders;

use Gimt\Support\Format;

/** AdminOrderRow in admin.ts, shared by the order list, the dashboard and customer pages. */
final class OrderRows
{
    public const COLUMNS = 'o.id, o.order_number, o.user_id, o.contact_name, o.contact_email, o.contact_phone, u.avatar, o.item_count, o.grand_total,
        o.status, o.payment_status, o.payment_method, o.is_test, o.ship_city, o.created_at';
    public const FROM = 'orders o JOIN users u ON u.id = o.user_id';

    public static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'order_number' => $row['order_number'],
            'customer' => [
                'id' => $row['user_id'],
                'name' => $row['contact_name'],
                'email' => $row['contact_email'],
                'phone' => $row['contact_phone'],
                'avatar' => $row['avatar'],
            ],
            'item_count' => $row['item_count'],
            'grand_total' => Format::money($row['grand_total']),
            'status' => $row['status'],
            'payment_status' => $row['payment_status'],
            'payment_method' => $row['payment_method'],
            'is_test' => (bool) $row['is_test'],
            'city' => $row['ship_city'],
            'created_at' => Format::iso($row['created_at']),
        ];
    }
}
