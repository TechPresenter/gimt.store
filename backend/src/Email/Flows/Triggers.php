<?php
declare(strict_types=1);

namespace Gimt\Email\Flows;

use Gimt\Admin\Common\Sales;
use Gimt\Core\Db;
use Gimt\Email\Tracking;
use Gimt\Support\Hooks;
use Gimt\Support\Money;
use Gimt\Support\Pricing;

/** Brings people into flows: at once when something happens in the shop, and by a search every minute for what does not happen. */
final class Triggers
{
    /** People one search takes per flow; the rest follow a minute later. */
    private const PORTION = 200;
    /** How long after its moment an occasion still counts, in case cron has not run. */
    private const LATE_HOURS = 24;

    // ── What happens in the shop ────────────────────────────

    public static function listen(): void
    {
        Hooks::on('user.registered', self::registered(...));
        Hooks::on('user.registered', static fn (array $user) => self::begin('account_created', $user['email'], $user['id'], "user:{$user['id']}"));
        Hooks::on('newsletter.subscribed', self::subscribed(...));
        Hooks::on('order.placed', self::ordered(...));
        Hooks::on('order.payment_pending', static fn (array $order) => self::order('payment_pending', $order));
        Hooks::on('order.shipped', static fn (array $order) => self::order('order_shipped', $order));
        Hooks::on('order.status', static fn (array $order, string $from, string $to, bool $notify) => $to === 'delivered' && $notify ? self::order('order_delivered', $order) : null);
        Hooks::on('ebook.ready', static fn (array $order) => self::order('ebook_bought', $order));
        Hooks::on('quote.received', static fn (array $quote) => self::quote('quote_received', $quote));
        Hooks::on('quote.sent', static fn (array $quote) => self::quote('quote_sent', $quote));
        Hooks::on('product.restocked', static fn (int $id) => self::signal('back_in_stock', $id, null, null));
        Hooks::on('product.price_changed', static fn (int $id, int $old, int $new) => $new < $old ? self::signal('wishlist_cheaper', $id, $old, $new) : null);
    }

    /** @param ?callable(array): bool $suits checks the settings of the trigger */
    private static function begin(string $trigger, string $email, ?int $userId, string $subject, array $ids = [], ?callable $suits = null): void
    {
        foreach (Flows::active($trigger) as $flow) {
            if ($suits === null || $suits($flow['doc']['trigger']['settings'])) {
                Entry::offer($flow, $email, $userId, $subject, $ids);
            }
        }
    }

    /** Who came in through the newsletter, a popup or a quotation before having an account: orders of the account count from now on. */
    private static function registered(array $user): void
    {
        Db::exec("UPDATE email_flow_runs SET user_id = ? WHERE email = ? AND user_id IS NULL AND status = 'active'", [$user['id'], $user['email']]);
    }

    /** Popups name themselves in the source: "popup" or "popup:{id}". */
    private static function subscribed(string $email, ?string $source): void
    {
        [$kind, $popup] = explode(':', (string) $source, 2) + [1 => ''];
        $userId = self::accountOf($email);
        $day = date('Ymd');
        $kind === 'popup'
            ? self::begin('popup', $email, $userId, "popup:$day", [], static fn (array $settings): bool => in_array($settings['popup'], [null, '', $popup], true))
            : self::begin('newsletter', $email, $userId, "newsletter:$day");
    }

    private static function ordered(array $order): void
    {
        Tracking::credit($order);
        Goals::check(self::emailOf($order), 'ordered');
        $isFirst = static fn (): bool => Db::value('SELECT COUNT(*) FROM orders o WHERE o.user_id = ? AND ' . Sales::COUNTED, [$order['user_id']]) === 1;
        self::order('order_placed', $order, static fn (array $settings): bool => !$settings['first_only'] || $isFirst());
    }

    private static function order(string $trigger, array $order, ?callable $suits = null): void
    {
        self::begin($trigger, self::emailOf($order), $order['user_id'], "order:{$order['id']}", ['order_id' => $order['id']], $suits);
    }

    /** Consent and limits belong to the address of the account. */
    private static function emailOf(array $order): string
    {
        return Db::value('SELECT email FROM users WHERE id = ?', [$order['user_id']]);
    }

    /** The quotation goes to the address in the request, which may be another one than that of the account; so do these mails. */
    private static function quote(string $trigger, array $quote): void
    {
        self::begin($trigger, $quote['email'], self::accountOf($quote['email']), "quote:{$quote['id']}", ['quote_id' => $quote['id']]);
    }

    private static function accountOf(string $email): ?int
    {
        return Db::value('SELECT id FROM users WHERE email = ?', [$email]);
    }

    /** A popular book may be on thousands of wishlists, so telling everybody is left to cron. */
    private static function signal(string $type, int $productId, ?int $oldPrice, ?int $newPrice): void
    {
        if (Db::value("SELECT 1 FROM email_flows WHERE status = 'active' AND trigger_type = ? LIMIT 1", [$type]) !== null) {
            Db::insert('email_signals', ['type' => $type, 'product_id' => $productId, 'old_price' => $oldPrice, 'new_price' => $newPrice]);
        }
    }

    // ── What cron looks for ─────────────────────────────────

    /** @return int people who came in */
    public static function search(): int
    {
        return self::signals() + self::carts() + self::inactive() + self::coupons();
    }

    private static function signals(): int
    {
        $count = 0;
        Db::exec('DELETE FROM email_signals WHERE created_at < NOW() - INTERVAL 2 DAY');
        foreach (Db::all('SELECT * FROM email_signals ORDER BY id LIMIT 20') as $signal) {
            $flows = Flows::active($signal['type']);
            if ($signal['type'] === 'wishlist_cheaper') {
                $percent = 100 * ($signal['old_price'] - $signal['new_price']) / max(1, $signal['old_price']);
                $flows = array_filter($flows, static fn (array $flow): bool => $percent >= $flow['doc']['trigger']['settings']['min_percent']);
            }
            $people = $flows === [] ? [] : Db::all(
                "SELECT u.id, u.email FROM wishlists w JOIN users u ON u.id = w.user_id WHERE w.product_id = ? AND w.user_id > ? AND u.status = 'active' ORDER BY w.user_id LIMIT ?",
                [$signal['product_id'], $signal['last_user_id'], self::PORTION],
            );
            $ids = ['product_id' => $signal['product_id']] + ($signal['type'] === 'wishlist_cheaper' ? ['old_price' => $signal['old_price'], 'new_price' => $signal['new_price']] : []);
            $subject = $signal['type'] === 'wishlist_cheaper' ? "product:{$signal['product_id']}:{$signal['new_price']}" : "stock:{$signal['product_id']}:" . date('Ymd', strtotime($signal['created_at']));
            foreach ($people as $person) {
                foreach ($flows as $flow) {
                    $count += (int) Entry::offer($flow, $person['email'], $person['id'], $subject, $ids);
                }
                Db::exec('UPDATE email_signals SET last_user_id = GREATEST(last_user_id, ?) WHERE id = ?', [$person['id'], $signal['id']]);
            }
            if (count($people) < self::PORTION) {
                Db::delete('email_signals', ['id' => $signal['id']]);
            }
        }
        return $count;
    }

    private static function carts(): int
    {
        $count = 0;
        foreach (Flows::active('cart_abandoned') as $flow) {
            ['after_minutes' => $after, 'min_value' => $minimum] = $flow['doc']['trigger']['settings'];
            // Only carts left alone after the flow was switched on: starting it must not reach back for weeks.
            $carts = Db::all(
                "SELECT * FROM (
                    SELECT c.id, c.user_id, u.email, GREATEST(c.updated_at, MAX(ci.created_at)) AS touched_at
                    FROM carts c JOIN users u ON u.id = c.user_id JOIN cart_items ci ON ci.cart_id = c.id JOIN products p ON p.id = ci.product_id AND p.status = 'active'
                    WHERE u.status = 'active' GROUP BY c.id, c.user_id, u.email, c.updated_at
                 ) x
                 WHERE touched_at <= NOW() - INTERVAL ? MINUTE AND touched_at > GREATEST(NOW() - INTERVAL ? MINUTE, ? - INTERVAL ? MINUTE)
                   AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = x.user_id AND o.created_at >= x.touched_at)
                   AND NOT EXISTS (SELECT 1 FROM email_flow_runs r WHERE r.flow_id = ? AND r.email = x.email AND r.subject = CONCAT('cart:', x.id, ':', UNIX_TIMESTAMP(x.touched_at)))
                 ORDER BY touched_at LIMIT ?",
                [$after, $after + 60 * self::LATE_HOURS, $flow['activated_at'], $after, $flow['id'], self::PORTION],
            );
            foreach ($carts as $cart) {
                $refusal = $minimum > 0 && self::cartValue($cart['id']) < Money::paise($minimum) ? 'The cart is worth less than ' . Money::format(Money::paise($minimum)) . '.' : null;
                $count += (int) Entry::offer($flow, $cart['email'], $cart['user_id'], "cart:{$cart['id']}:" . strtotime($cart['touched_at']), ['cart_id' => $cart['id']], $refusal);
            }
        }
        return $count;
    }

    /** In paise. */
    private static function cartValue(int $cartId): int
    {
        $quantities = Db::pairs('SELECT product_id, qty FROM cart_items WHERE cart_id = ?', [$cartId]);
        $prices = Pricing::forProducts(array_keys($quantities));
        return array_sum(array_map(static fn (int $id, int $qty): int => ($prices[$id]['price'] ?? 0) * $qty, array_keys($quantities), $quantities));
    }

    private static function inactive(): int
    {
        $count = 0;
        foreach (Flows::active('inactive') as $flow) {
            $days = $flow['doc']['trigger']['settings']['days'];
            $customers = Db::all(
                "SELECT u.id, u.email, x.order_id FROM (SELECT o.user_id, MAX(o.placed_at) AS last_at, MAX(o.id) AS order_id FROM orders o WHERE " . Sales::COUNTED . " GROUP BY o.user_id) x
                 JOIN users u ON u.id = x.user_id
                 WHERE u.status = 'active' AND x.last_at + INTERVAL ? DAY <= NOW() AND x.last_at + INTERVAL ? DAY > GREATEST(NOW() - INTERVAL ? HOUR, ?)
                   AND NOT EXISTS (SELECT 1 FROM email_flow_runs r WHERE r.flow_id = ? AND r.email = u.email AND r.subject = CONCAT('inactive:', x.order_id))
                 ORDER BY x.last_at LIMIT ?",
                [$days, $days, self::LATE_HOURS, $flow['activated_at'], $flow['id'], self::PORTION],
            );
            foreach ($customers as $customer) {
                $count += (int) Entry::offer($flow, $customer['email'], $customer['id'], "inactive:{$customer['order_id']}", []);
            }
        }
        return $count;
    }

    private static function coupons(): int
    {
        $count = 0;
        foreach (Flows::active('coupon_expiring') as $flow) {
            $days = $flow['doc']['trigger']['settings']['days_before'];
            // Coupons that were valid for less than that from the start need no reminder.
            $coupons = Db::all(
                "SELECT c.id, e.email FROM email_coupons e JOIN coupons c ON c.id = e.coupon_id
                 WHERE c.used_count = 0 AND c.is_active = 1 AND c.ends_at > NOW() AND c.ends_at - INTERVAL ? DAY <= NOW() AND c.ends_at - INTERVAL ? DAY > GREATEST(NOW() - INTERVAL ? HOUR, ?, e.created_at)
                   AND NOT EXISTS (SELECT 1 FROM email_flow_runs r WHERE r.flow_id = ? AND r.email = e.email AND r.subject = CONCAT('coupon:', c.id))
                 ORDER BY c.ends_at LIMIT ?",
                [$days, $days, self::LATE_HOURS, $flow['activated_at'], $flow['id'], self::PORTION],
            );
            foreach ($coupons as $coupon) {
                $count += (int) Entry::offer($flow, $coupon['email'], self::accountOf($coupon['email']), "coupon:{$coupon['id']}", ['coupon_id' => $coupon['id']]);
            }
        }
        return $count;
    }
}
