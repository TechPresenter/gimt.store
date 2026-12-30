<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Db;

/** Notifications in the admin bell menu. */
final class Notifier
{
    /**
     * @param string $type order | low_stock | bulk_quote | review | return | vendor | contact | security
     * @param string|null $link admin path such as /admin/orders/12
     */
    public static function add(string $type, string $title, ?string $body = null, ?string $link = null): void
    {
        Db::insert('notifications', [
            'type' => $type,
            'title' => mb_substr($title, 0, 160),
            'body' => $body === null ? null : mb_substr($body, 0, 300),
            'link' => $link,
        ]);
    }

    /** For problems that repeat: at most once a day under the same title. */
    public static function daily(string $type, string $title, ?string $body = null, ?string $link = null): void
    {
        if (Db::value('SELECT 1 FROM notifications WHERE title = ? AND created_at > NOW() - INTERVAL 1 DAY LIMIT 1', [mb_substr($title, 0, 160)]) === null) {
            self::add($type, $title, $body, $link);
        }
    }

    /** Replaces an unread alert about the same product instead of piling up. */
    public static function lowStock(array $product, int $left): void
    {
        $link = '/admin/inventory?q=' . rawurlencode($product['sku']);
        Db::delete('notifications', ['type' => 'low_stock', 'link' => $link, 'read_at' => null]);
        self::add('low_stock', $left > 0 ? "Low stock: {$product['name']}" : "Out of stock: {$product['name']}", $left > 0 ? "Only $left left." : null, $link);
    }
}
