<?php
declare(strict_types=1);

namespace Gimt\Email\Flows;

use Gimt\Core\Db;
use Gimt\Email\Context;
use Gimt\Support\Features;
use Gimt\Support\Money;
use Gimt\Support\ProductCards;

/**
 * What a person's way through a flow is about: an order, a cart, a quotation, a product or a coupon. A run stores only
 * the ids; everything is read again for each mail, so nobody is reminded of a cart they have emptied.
 *
 * Ids: order_id, cart_id, quote_id, product_id, old_price and new_price (paise), coupon_id.
 */
final class Occasion
{
    private const ORDER_TRIGGERS = ['order_placed', 'payment_pending', 'order_shipped', 'order_delivered', 'ebook_bought'];
    /** What has to be switched on in the shop for a trigger. */
    private const FEATURES = ['cart_abandoned' => 'buying', 'wishlist_cheaper' => 'wishlist', 'back_in_stock' => 'wishlist', 'coupon_expiring' => 'coupons'];

    /** Is what a flow writes about switched off in the shop? */
    public static function isOff(array $doc): bool
    {
        $needed = self::FEATURES[$doc['trigger']['type']] ?? null;
        return ($needed !== null && !Features::on($needed)) || ($doc['goal'] === 'reviewed' && !Features::on('review_writing'));
    }

    /**
     * @param array<string, int> $ids
     * @param array{name: ?string} $person People::find()
     */
    public static function context(string $trigger, array $ids, array $person): Context
    {
        $context = (new Context())->person($person['name']);
        $order = self::row('orders', $ids['order_id'] ?? null);
        if ($order !== null) {
            // The name typed at checkout is used only for confirmed addresses, like the one of the account.
            $context = $context->order($order)->person($person['name'] === null ? null : $order['contact_name']);
            $shipment = Db::one('SELECT * FROM shipments WHERE order_id = ? ORDER BY id DESC LIMIT 1', [$order['id']]);
            $context = $shipment === null ? $context : $context->shipment($shipment);
        }
        $quote = self::row('bulk_quotes', $ids['quote_id'] ?? null);
        if ($quote !== null) {
            // Before staff have answered, everything in the request was typed by somebody we do not know.
            $context = $trigger === 'quote_sent' ? $context->quote($quote) : $context->with(['quote_number' => $quote['quote_number']]);
        }
        $cart = self::row('carts', $ids['cart_id'] ?? null);
        $context = $cart === null ? $context : $context->cart($cart);
        $context = isset($ids['product_id']) ? $context->product($ids['product_id'], $ids['old_price'] ?? null) : $context;
        return $context->coupon(self::coupon($ids));
    }

    /** The personal coupon while it can still be used. */
    private static function coupon(array $ids): ?array
    {
        return isset($ids['coupon_id']) && Features::on('coupons')
            ? Db::one('SELECT * FROM coupons WHERE id = ? AND is_active = 1 AND ends_at > NOW() AND used_count = 0', [$ids['coupon_id']])
            : null;
    }

    /** Why the flow has lost its purpose for this person, or null. */
    public static function isOver(string $trigger, array $ids, ?int $userId): ?string
    {
        if (in_array($trigger, self::ORDER_TRIGGERS, true)) {
            $order = Db::one('SELECT status, payment_status FROM orders WHERE id = ?', [$ids['order_id']]);
            return match (true) {
                $order === null => 'The order no longer exists.',
                $order['status'] === 'cancelled' => 'The order was cancelled.',
                $order['status'] === 'returned', $order['payment_status'] === 'refunded' => 'The order was returned or refunded.',
                $trigger === 'payment_pending' && $order['status'] !== 'pending_payment' => 'The order has been paid.',
                default => null,
            };
        }
        return match ($trigger) {
            'cart_abandoned' => Db::value('SELECT 1 FROM cart_items WHERE cart_id = ? LIMIT 1', [$ids['cart_id']]) === null ? 'The cart is empty.' : null,
            'wishlist_cheaper', 'back_in_stock' => self::isGone($trigger, $ids, $userId),
            'quote_received', 'quote_sent' => match (Db::value('SELECT status FROM bulk_quotes WHERE id = ?', [$ids['quote_id']])) {
                null => 'The quote request no longer exists.',
                'accepted', 'rejected', 'fulfilled', 'closed' => 'The quotation has been answered or closed.',
                default => null,
            },
            'coupon_expiring' => self::coupon($ids) === null ? 'The coupon has been used or has ended.' : null,
            default => null,
        };
    }

    private static function isGone(string $trigger, array $ids, ?int $userId): ?string
    {
        $card = ProductCards::byIds([$ids['product_id']])[0] ?? null;
        return match (true) {
            $card === null, !$card['in_stock'] => 'The product cannot be bought at the moment.',
            Db::value('SELECT 1 FROM wishlists WHERE user_id = ? AND product_id = ?', [$userId, $ids['product_id']]) === null => 'The product is no longer on the wishlist.',
            $trigger === 'wishlist_cheaper' && Money::paise($card['price']) > $ids['new_price'] => 'The price has gone up again.',
            default => null,
        };
    }

    /** The latest occasion of a person, to try a flow out; null when there is none. @return ?array<string, int> */
    public static function latest(string $trigger, array $person): ?array
    {
        $userId = $person['user_id'];
        $find = static function (string $key, string $sql) use ($userId): ?array {
            $id = Db::value($sql, [$userId]);
            return $id === null ? null : [$key => $id];
        };
        return match ($trigger) {
            'order_placed', 'ebook_bought' => $find('order_id', "SELECT MAX(id) FROM orders WHERE user_id = ? AND status NOT IN ('pending_payment', 'cancelled')" . ($trigger === 'ebook_bought' ? ' AND has_digital = 1' : '')),
            'payment_pending' => $find('order_id', "SELECT MAX(id) FROM orders WHERE user_id = ? AND status = 'pending_payment'"),
            'order_shipped' => $find('order_id', 'SELECT MAX(o.id) FROM orders o JOIN shipments s ON s.order_id = o.id WHERE o.user_id = ?'),
            'order_delivered' => $find('order_id', "SELECT MAX(id) FROM orders WHERE user_id = ? AND status = 'delivered'"),
            'cart_abandoned' => $find('cart_id', 'SELECT MAX(c.id) FROM carts c JOIN cart_items ci ON ci.cart_id = c.id WHERE c.user_id = ?'),
            'wishlist_cheaper', 'back_in_stock' => $find('product_id', 'SELECT product_id FROM wishlists WHERE user_id = ? ORDER BY created_at DESC LIMIT 1'),
            'quote_received', 'quote_sent' => self::latestQuote($trigger, $person['email']),
            default => [],
        };
    }

    private static function latestQuote(string $trigger, string $email): ?array
    {
        $id = Db::value('SELECT MAX(id) FROM bulk_quotes WHERE email = ?' . ($trigger === 'quote_sent' ? ' AND quoted_amount IS NOT NULL' : ''), [$email]);
        return $id === null ? null : ['quote_id' => $id];
    }

    private static function row(string $table, ?int $id): ?array
    {
        return $id === null ? null : Db::one("SELECT * FROM $table WHERE id = ?", [$id]);
    }
}
