<?php
declare(strict_types=1);

namespace Gimt\Store\Checkout;

use Gimt\Core\Db;
use Gimt\Support\CategoryTree;
use Gimt\Support\Features;
use Gimt\Support\Money;

/**
 * Decides whether a coupon applies and records its use. An unpaid online order holds its coupon until it is
 * paid or cancelled, so a limited coupon cannot be handed out twice while payments are under way.
 */
final class Coupons
{
    private const NONE = ['coupon' => null, 'discount' => 0, 'covered' => [], 'free_shipping' => false, 'message' => null];

    /**
     * @param array<int, array> $lines CartService::lines()
     * @param bool $lock locks the coupon row, so that its limits hold until the order is written
     * @return array{coupon: ?array, discount: int, covered: list<int>, free_shipping: bool, message: ?string} message = why it does not apply
     */
    public static function apply(?string $code, array $lines, ?int $userId, bool $lock = false): array
    {
        if ($code === null || $lines === []) {
            return self::NONE;
        }
        if (!Features::on('coupons')) {
            return ['message' => 'Coupons are not available at the moment.'] + self::NONE;
        }
        $coupon = Db::one(
            'SELECT *, (starts_at IS NULL OR starts_at <= NOW()) AS has_started, (ends_at IS NOT NULL AND ends_at <= NOW()) AS has_ended
             FROM coupons WHERE code = ?' . ($lock ? ' FOR UPDATE' : ''),
            [$code],
        );
        if ($coupon === null || !$coupon['is_active']) {
            return ['message' => 'This coupon code is not valid.'] + self::NONE;
        }
        $covered = self::covered($coupon, $lines);
        $eligible = array_sum(array_map(static fn (int $key): int => $lines[$key]['price'] * $lines[$key]['qty'], $covered));
        $problem = self::problem($coupon, $lines, $covered, $eligible) ?? self::limitProblem($coupon, $userId);
        if ($problem !== null) {
            return ['message' => $problem] + self::NONE;
        }
        return [
            'coupon' => $coupon,
            'discount' => OrderRules::couponDiscount($coupon, $eligible),
            'covered' => $covered,
            'free_shipping' => $coupon['type'] === 'free_shipping',
            'message' => null,
        ];
    }

    /** Counts the use of an order's coupon, once per order. Call inside the order's transaction. */
    public static function redeem(array $order): void
    {
        $couponId = $order['coupon_code'] === null ? null : Db::value('SELECT id FROM coupons WHERE code = ? FOR UPDATE', [$order['coupon_code']]);
        if ($couponId === null || Db::value('SELECT id FROM coupon_redemptions WHERE order_id = ?', [$order['id']]) !== null) {
            return;
        }
        Db::insert('coupon_redemptions', [
            'coupon_id' => $couponId,
            'user_id' => $order['user_id'],
            'order_id' => $order['id'],
            'amount' => $order['coupon_discount'],
        ]);
        Db::exec('UPDATE coupons SET used_count = used_count + 1, updated_at = updated_at WHERE id = ?', [$couponId]);
    }

    /** Gives the use back when an order is cancelled. */
    public static function release(int $orderId): void
    {
        $couponId = Db::value('SELECT coupon_id FROM coupon_redemptions WHERE order_id = ?', [$orderId]);
        if ($couponId !== null && Db::value('SELECT id FROM coupons WHERE id = ? FOR UPDATE', [$couponId]) !== null && Db::delete('coupon_redemptions', ['order_id' => $orderId]) === 1) {
            Db::exec('UPDATE coupons SET used_count = GREATEST(used_count, 1) - 1, updated_at = updated_at WHERE id = ?', [$couponId]);
        }
    }

    /** @return list<int> keys of the lines the coupon counts and discounts */
    private static function covered(array $coupon, array $lines): array
    {
        if ($coupon['category_id'] === null) {
            return array_keys($lines);
        }
        $categories = CategoryTree::descendantIds($coupon['category_id']);
        return array_keys(array_filter($lines, static fn (array $line): bool => in_array($line['category_id'], $categories, true)));
    }

    private static function problem(array $coupon, array $lines, array $covered, int $eligible): ?string
    {
        $minimum = Money::paise($coupon['min_subtotal']);
        $scope = $coupon['category_id'] === null ? '' : ' from ' . (CategoryTree::find($coupon['category_id'])['name'] ?? 'the coupon\'s category');
        return match (true) {
            !$coupon['has_started'] => 'This coupon is not active yet.',
            (bool) $coupon['has_ended'] => 'This coupon has expired.',
            $covered === [] => "This coupon is only for products$scope.",
            $eligible < $minimum => 'Add products' . $scope . ' worth ' . Money::format($minimum - $eligible) . ' more to use this coupon.',
            $coupon['type'] === 'free_shipping' && !in_array('physical', array_column($lines, 'type'), true) => 'This coupon is for free delivery, and your cart has nothing to deliver.',
            default => null,
        };
    }

    private static function limitProblem(array $coupon, ?int $userId): ?string
    {
        $held = Db::one(
            "SELECT COUNT(*) AS everyone, COALESCE(SUM(user_id = ?), 0) AS mine, MAX(IF(user_id = ?, order_number, NULL)) AS my_order
             FROM orders WHERE status = 'pending_payment' AND coupon_code = ?",
            [$userId, $userId, $coupon['code']],
        );
        // Made by an e-mail flow for one person, whose mail says so.
        if ($userId !== null && Db::value('SELECT 1 FROM email_coupons e JOIN users u ON u.id = ? WHERE e.coupon_id = ? AND e.email <> u.email', [$userId, $coupon['id']]) !== null) {
            return 'This is a personal coupon. It works only with the account of the e-mail address it was sent to.';
        }
        $waiting = $held['my_order'] === null ? null : "This coupon is held by your unpaid order {$held['my_order']}. Pay for that order, or cancel it to use the coupon here.";

        if ($coupon['usage_limit'] !== null && $coupon['used_count'] + $held['everyone'] >= $coupon['usage_limit']) {
            return $waiting ?? 'This coupon has been fully used.';
        }
        if ($userId === null) {
            return null;
        }
        if ($coupon['first_order_only']) {
            $earlier = Db::value("SELECT order_number FROM orders WHERE user_id = ? AND status NOT IN ('cancelled', 'pending_payment') LIMIT 1", [$userId]);
            if ($earlier !== null || $waiting !== null) {
                return $earlier !== null ? 'This coupon is for your first order only.' : $waiting;
            }
        }
        if ($coupon['per_user_limit'] !== null) {
            $used = Db::value('SELECT COUNT(*) FROM coupon_redemptions WHERE coupon_id = ? AND user_id = ?', [$coupon['id'], $userId]);
            if ($used + $held['mine'] >= $coupon['per_user_limit']) {
                return $used >= $coupon['per_user_limit'] ? 'You have already used this coupon.' : $waiting;
            }
        }
        return null;
    }
}
