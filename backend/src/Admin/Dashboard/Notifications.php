<?php
declare(strict_types=1);

namespace Gimt\Admin\Dashboard;

use Gimt\Core\Db;
use Gimt\Support\Permissions;

/** The bell menu. Staff only see notifications about areas their role can open; read marks are shared by the team. */
final class Notifications
{
    /** notification type => resource */
    private const RESOURCES = [
        'order' => 'orders',
        'return' => 'orders',
        'low_stock' => 'inventory',
        'bulk_quote' => 'bulk_orders',
        'review' => 'reviews',
        'vendor' => 'vendors',
        'contact' => 'customers',
        'security' => 'staff',
    ];

    /** @return list<string> */
    public static function types(string $role): array
    {
        return array_keys(array_filter(self::RESOURCES, static fn (string $resource): bool => Permissions::can($role, $resource, 'view')));
    }

    public static function unread(string $role): int
    {
        $types = self::types($role);
        return Db::value('SELECT COUNT(*) FROM notifications WHERE read_at IS NULL AND type IN (' . Db::in($types) . ')', $types);
    }
}
