<?php
declare(strict_types=1);

namespace Gimt\Store\Checkout;

use Gimt\Support\Money;

/**
 * The arithmetic of an order, shared by the cart, the quote and order placement. No database, no settings.
 * All amounts are integer paise. $coupon and $method are rows of coupons and shipping_methods.
 */
final class OrderRules
{
    /** The only method that can become free of charge. */
    public const STANDARD = 'standard';

    /** What a coupon takes off the lines it covers; a free-delivery coupon takes nothing off them. */
    public static function couponDiscount(array $coupon, int $eligible): int
    {
        $discount = match ($coupon['type']) {
            'percent' => Money::percent($eligible, $coupon['value']),
            'fixed' => Money::paise($coupon['value']),
            default => 0,
        };
        if ($coupon['type'] === 'percent' && $coupon['max_discount'] !== null) {
            $discount = min($discount, Money::paise($coupon['max_discount']));
        }
        return min($discount, $eligible);
    }

    /**
     * Adds gross, discount, total and tax to every line. The discount is shared over the covered lines
     * by value, so the shares add up exactly.
     *
     * @param array<int, array{price: int, qty: int, gst_rate: string}> $lines
     * @param list<int> $covered keys of the lines the coupon applies to
     */
    public static function priceLines(array $lines, int $discount = 0, array $covered = []): array
    {
        $gross = array_map(static fn (array $line): int => $line['price'] * $line['qty'], $lines);
        $shares = Money::allocate($discount, array_intersect_key($gross, array_flip($covered)));
        foreach ($lines as $key => $line) {
            $share = $shares[$key] ?? 0;
            $total = $gross[$key] - $share;
            $lines[$key] = ['gross' => $gross[$key], 'discount' => $share, 'total' => $total, 'tax' => Money::splitGst($total, $line['gst_rate'])['tax']] + $line;
        }
        return $lines;
    }

    /**
     * base + every started 500 g above the base weight + PIN code extra; free on the standard method
     * once the discounted physical subtotal reaches free_above, or with a free-delivery coupon.
     */
    public static function shippingCharge(array $method, int $grams, int $physicalTotal, int $pincodeExtra = 0, bool $freeCoupon = false): int
    {
        if ($method['code'] === self::STANDARD && ($freeCoupon || self::reachesFree($method, $physicalTotal))) {
            return 0;
        }
        $steps = intdiv(max(0, $grams - $method['base_weight_grams']) + 499, 500);
        return Money::paise($method['base_charge']) + $steps * Money::paise($method['per_500g_charge']) + $pincodeExtra;
    }

    /** Still needed for free standard delivery; 0 when reached or when the method never becomes free. */
    public static function freeShippingGap(?array $method, int $physicalTotal, bool $freeCoupon = false): int
    {
        if ($method === null || $method['code'] !== self::STANDARD || $method['free_above'] === null || $freeCoupon) {
            return 0;
        }
        return max(0, Money::paise($method['free_above']) - $physicalTotal);
    }

    /**
     * Why cash on delivery is not possible, or null. $total is the amount before the COD fee; both limits are inclusive.
     */
    public static function codProblem(bool $enabled, bool $hasDigital, bool $pincodeAllows, int $total, int $min, int $max): ?string
    {
        return match (true) {
            !$enabled => 'Cash on delivery is not available right now.',
            $hasDigital => 'Cash on delivery is not available for e-books and other digital products.',
            !$pincodeAllows => 'Cash on delivery is not available at this PIN code.',
            $total < $min => 'Cash on delivery is available on orders of ' . Money::format($min) . ' or more.',
            $total > $max => 'Cash on delivery is available on orders up to ' . Money::format($max) . '.',
            default => null,
        };
    }

    /**
     * CartTotals in paise, from lines that went through priceLines().
     *
     * @return array<string, int>
     */
    public static function totals(array $lines, int $shipping = 0, int $codFee = 0, int $freeShippingGap = 0): array
    {
        $mrp = array_sum(array_map(static fn (array $line): int => $line['mrp'] * $line['qty'], $lines));
        $subtotal = array_sum(array_column($lines, 'gross'));
        $coupon = array_sum(array_column($lines, 'discount'));
        return [
            'item_count' => array_sum(array_column($lines, 'qty')),
            'mrp_total' => $mrp,
            'subtotal' => $subtotal,
            'product_discount' => $mrp - $subtotal,
            'coupon_discount' => $coupon,
            'shipping_total' => $shipping,
            'cod_fee' => $codFee,
            'tax_total' => array_sum(array_column($lines, 'tax')),
            'grand_total' => $subtotal - $coupon + $shipping + $codFee,
            'you_save' => $mrp - $subtotal + $coupon,
            'free_shipping_gap' => $freeShippingGap,
        ];
    }

    private static function reachesFree(array $method, int $physicalTotal): bool
    {
        return $method['free_above'] !== null && $physicalTotal >= Money::paise($method['free_above']);
    }
}
