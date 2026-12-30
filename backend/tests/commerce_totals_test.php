<?php
declare(strict_types=1);

use Gimt\Store\Checkout\OrderRules;

$line = static fn (int $price, int $qty, string $gst = '0.00', ?int $mrp = null): array => ['price' => $price, 'mrp' => $mrp ?? $price, 'qty' => $qty, 'gst_rate' => $gst];
$standard = ['code' => 'standard', 'base_charge' => '49.00', 'base_weight_grams' => 1000, 'per_500g_charge' => '20.00', 'free_above' => '499.00'];
$coupon = static fn (string $type, string $value, ?string $max = null): array => ['type' => $type, 'value' => $value, 'max_discount' => $max];

test('coupon shares add up to the paisa and never exceed a line', static function () use ($line): void {
    $lines = OrderRules::priceLines([$line(3333, 1), $line(3333, 1), $line(3334, 1), $line(5, 1)], 1000, [0, 1, 2, 3]);
    same(1000, array_sum(array_column($lines, 'discount')));
    same(10005 - 1000, array_sum(array_column($lines, 'total')));
    for ($i = 0; $i < 300; $i++) {
        $random = [];
        for ($n = random_int(1, 8); $n > 0; $n--) {
            $random[] = $line(random_int(1, 99999), random_int(1, 5), ['0.00', '5.00', '12.00', '18.00'][random_int(0, 3)]);
        }
        $covered = array_keys(array_filter($random, static fn (): bool => random_int(0, 2) > 0));
        $eligible = array_sum(array_map(static fn (int $k): int => $random[$k]['price'] * $random[$k]['qty'], $covered));
        $discount = random_int(0, $eligible);
        $priced = OrderRules::priceLines($random, $discount, $covered);
        same($discount, array_sum(array_column($priced, 'discount')), 'shares');
        foreach ($priced as $key => $row) {
            check($row['total'] >= 0 && $row['discount'] >= 0 && $row['tax'] <= $row['total'], 'a share is larger than its line');
            check($row['discount'] === 0 || in_array($key, $covered, true), 'a line outside the coupon got a discount');
        }
        $totals = OrderRules::totals($priced, 4900, 4000);
        same($totals['subtotal'] - $discount + 8900, $totals['grand_total']);
        same(array_sum(array_column($priced, 'tax')), $totals['tax_total']);
    }
});

test('coupon types, cap and limits', static function () use ($coupon): void {
    same(10_000, OrderRules::couponDiscount($coupon('percent', '20.00', '100.00'), 99_900));
    same(1_999, OrderRules::couponDiscount($coupon('percent', '20.00', '100.00'), 9_995));
    same(4_995, OrderRules::couponDiscount($coupon('fixed', '50.00'), 4_995), 'fixed is limited to what is bought');
    same(5_000, OrderRules::couponDiscount($coupon('fixed', '50.00'), 99_900));
    same(0, OrderRules::couponDiscount($coupon('free_shipping', '0.00'), 99_900));
    same(12_345, OrderRules::couponDiscount($coupon('percent', '100.00'), 12_345));
});

test('GST is contained in the price', static function () use ($line): void {
    [$taxed, $free] = OrderRules::priceLines([$line(11_800, 1, '18.00'), $line(10_000, 2, '0.00')]);
    same([1_800, 0], [$taxed['tax'], $free['tax']]);
    same(535, OrderRules::priceLines([$line(12_485, 1, '12.00')], 7_490, [0])[0]['tax'], '49.95 at 12% contains 5.35');
});

test('delivery charge: base weight, 500 g steps, extras and the free limit', static function () use ($standard): void {
    $charge = static fn (int $grams, int $total = 0, int $extra = 0, bool $free = false, array $method = []): int => OrderRules::shippingCharge($method + $standard, $grams, $total, $extra, $free);
    same([4900, 4900, 6900, 6900, 8900], array_map($charge, [0, 1000, 1001, 1500, 1501]));
    same(4900 + 5000, $charge(500, 0, 5000));
    same([4900, 0, 0], [$charge(500, 49_899), $charge(500, 49_900), $charge(9000, 60_000, 5000)]);
    same(0, $charge(500, 100, 5000, true));
    $express = ['code' => 'express', 'base_charge' => '99.00'];
    same([9900, 9900], [$charge(500, 99_900, 0, false, $express), $charge(500, 100, 0, true, $express)], 'express is never free');
    same(4900, $charge(500, 99_900, 0, false, ['free_above' => null]));
    same([100, 0, 0, 0], [
        OrderRules::freeShippingGap($standard, 49_800),
        OrderRules::freeShippingGap($standard, 49_900),
        OrderRules::freeShippingGap($standard, 100, true),
        OrderRules::freeShippingGap(null, 100),
    ]);
});

test('cash on delivery limits are inclusive', static function (): void {
    $problem = static fn (int $total, bool $enabled = true, bool $digital = false, bool $pin = true): ?string => OrderRules::codProblem($enabled, $digital, $pin, $total, 10_000, 500_000);
    same([null, null], [$problem(10_000), $problem(500_000)]);
    check(str_contains($problem(9_999), '₹100 or more') && str_contains($problem(500_001), 'up to ₹5,000'), 'limits are not explained');
    check($problem(20_000, enabled: false) !== null && $problem(20_000, digital: true) !== null && $problem(20_000, pin: false) !== null, 'COD offered where it must not be');
});

test('totals', static function () use ($line): void {
    $lines = OrderRules::priceLines([$line(8_000, 2, '0.00', 10_000), $line(4_950, 1, '18.00', 5_000)], 1_000, [0, 1]);
    same([
        'item_count' => 3, 'mrp_total' => 25_000, 'subtotal' => 20_950, 'product_discount' => 4_050, 'coupon_discount' => 1_000, 'shipping_total' => 4_900, 'cod_fee' => 4_000,
        'tax_total' => 719, 'grand_total' => 28_850, 'you_save' => 5_050, 'free_shipping_gap' => 0,
    ], OrderRules::totals($lines, 4_900, 4_000));
});
