<?php
declare(strict_types=1);

namespace Gimt\Messaging;

use Gimt\Core\Db;
use Gimt\Support\Features;
use Gimt\Support\Pricing;
use Gimt\Support\Settings;

/** The two messages that no event starts: forgotten carts and review requests. Run by cron before sending. */
final class WhatsAppReminders
{
    private const LIMIT = 100;
    private const DAY_STARTS = 9;
    private const DAY_ENDS = 21;

    public static function queue(): void
    {
        self::queueAt((int) date('G'));
    }

    private static function queueAt(int $hour): void
    {
        if ($hour < self::DAY_STARTS || $hour >= self::DAY_ENDS || !Settings::whatsappConfigured()) {
            return;
        }
        $delays = Db::pairs("SELECT event, delay_hours FROM whatsapp_rules WHERE is_active = 1 AND delay_hours IS NOT NULL AND event IN ('cart_abandoned', 'review_request')");
        if (isset($delays['cart_abandoned']) && Features::on('buying')) {
            self::carts($delays['cart_abandoned']);
        }
        if (isset($delays['review_request']) && Features::on('review_writing')) {
            self::reviews($delays['review_request']);
        }
    }

    /** Carts untouched for $hours, but not much longer: switching the rule on must not reach back for weeks. */
    private static function carts(int $hours): void
    {
        $carts = Db::all(
            "SELECT * FROM (
                SELECT c.id, c.user_id, u.name, u.phone, GREATEST(c.updated_at, MAX(ci.created_at)) AS touched_at
                FROM carts c JOIN users u ON u.id = c.user_id JOIN cart_items ci ON ci.cart_id = c.id
                WHERE u.whatsapp_marketing_opt_in = 1 AND u.status = 'active' AND u.phone IS NOT NULL
                GROUP BY c.id, c.user_id, u.name, u.phone, c.updated_at
             ) x
             WHERE touched_at BETWEEN NOW() - INTERVAL ? HOUR AND NOW() - INTERVAL ? HOUR
               AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = x.user_id AND o.created_at >= x.touched_at)
               AND NOT EXISTS (SELECT 1 FROM whatsapp_outbox w WHERE w.event = 'cart_abandoned' AND w.user_id = x.user_id AND w.created_at > NOW() - INTERVAL 7 DAY)
             ORDER BY touched_at LIMIT ?",
            [$hours + 24, $hours, self::LIMIT],
        );
        foreach ($carts as $cart) {
            $items = Db::all("SELECT p.id, p.name, ci.qty FROM cart_items ci JOIN products p ON p.id = ci.product_id WHERE ci.cart_id = ? AND p.status = 'active' ORDER BY ci.id", [$cart['id']]);
            if ($items === []) {
                continue;
            }
            $prices = Pricing::forProducts(array_column($items, 'id'));
            $total = array_sum(array_map(static fn (array $item): int => $prices[$item['id']]['price'] * $item['qty'], $items));
            WhatsApp::event('cart_abandoned', ['cart' => ['items' => array_column($items, 'name'), 'total' => $total] + $cart]);
        }
    }

    /** The request goes to the customer who agreed to it, not to the person the parcel was sent to. */
    private static function reviews(int $hours): void
    {
        $orders = Db::all(
            "SELECT o.*, u.name AS account_name, u.phone AS account_phone FROM orders o JOIN users u ON u.id = o.user_id
             WHERE o.status = 'delivered' AND o.delivered_at BETWEEN NOW() - INTERVAL ? HOUR AND NOW() - INTERVAL ? HOUR
               AND u.whatsapp_marketing_opt_in = 1 AND u.status = 'active' AND u.phone IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM whatsapp_outbox w WHERE w.once_key = CONCAT('review_request:', o.id))
               AND NOT EXISTS (SELECT 1 FROM reviews r JOIN order_items oi ON oi.product_id = r.product_id WHERE oi.order_id = o.id AND r.user_id = o.user_id)
             ORDER BY o.delivered_at LIMIT ?",
            [$hours + 72, $hours, self::LIMIT],
        );
        foreach ($orders as $order) {
            WhatsApp::event('review_request', ['order' => ['contact_name' => $order['account_name'], 'contact_phone' => $order['account_phone']] + $order]);
        }
    }
}
