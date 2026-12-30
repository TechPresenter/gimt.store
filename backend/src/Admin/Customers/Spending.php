<?php
declare(strict_types=1);

namespace Gimt\Admin\Customers;

use Gimt\Admin\Common\Sales;
use Gimt\Core\Db;
use Gimt\Support\Format;

/** What customers bought, counted like the sales reports. */
final class Spending
{
    /**
     * @param list<int> $userIds
     * @return array<int, array{order_count: int, total_spent: float, last_order_at: ?string}>
     */
    public static function of(array $userIds): array
    {
        $rows = Db::all(
            'SELECT o.user_id, COUNT(*) AS orders, SUM(' . Sales::REVENUE . ') AS spent, MAX(o.placed_at) AS last_order
             FROM orders o WHERE o.user_id IN (' . Db::in($userIds) . ') AND ' . Sales::COUNTED . ' GROUP BY o.user_id',
            $userIds,
        );
        $byUser = array_fill_keys($userIds, ['order_count' => 0, 'total_spent' => 0.0, 'last_order_at' => null]);
        foreach ($rows as $row) {
            $byUser[$row['user_id']] = ['order_count' => $row['orders'], 'total_spent' => Format::money($row['spent']), 'last_order_at' => Format::iso($row['last_order'])];
        }
        return $byUser;
    }
}
