<?php
declare(strict_types=1);

namespace Gimt\Admin\Auth;

use Gimt\Admin\Dashboard\Notifications;
use Gimt\Core\Db;
use Gimt\Support\Permissions;

/** Badge numbers: what waits for staff. Areas the role cannot open report 0. */
final class SidebarCounts
{
    /** counter => [resource, table and condition] */
    private const SOURCES = [
        'orders_to_process' => ['orders', "orders WHERE status IN ('placed', 'processing')"],
        'new_bulk_quotes' => ['bulk_orders', "bulk_quotes WHERE status = 'new'"],
        'pending_reviews' => ['reviews', "reviews WHERE status = 'pending'"],
        'open_returns' => ['orders', "return_requests WHERE status IN ('requested', 'approved', 'received')"],
        'low_stock' => ['inventory', "products WHERE type = 'physical' AND status <> 'archived' AND stock_qty BETWEEN 1 AND low_stock_threshold"],
        'new_messages' => ['customers', "contact_messages WHERE status = 'new'"],
        'vendor_applications' => ['vendors', "vendors WHERE status = 'applied'"],
    ];

    /** @return array<string, int> AdminMe.counts */
    public static function for(string $role): array
    {
        $visible = array_filter(self::SOURCES, static fn (array $source): bool => Permissions::can($role, $source[0], 'view'));
        $columns = array_map(static fn (string $name, array $source): string => "(SELECT COUNT(*) FROM $source[1]) AS $name", array_keys($visible), $visible);
        $counts = $columns === [] ? [] : Db::one('SELECT ' . implode(', ', $columns));
        return $counts + array_fill_keys(array_keys(self::SOURCES), 0) + ['unread_notifications' => Notifications::unread($role)];
    }
}
