<?php
declare(strict_types=1);

use Gimt\Support\Money;

test('rupees to paise', static function (): void {
    same(29950, Money::paise('299.50'));
    same(29950, Money::paise(299.5));
    same(29900, Money::paise(299));
    same(1999, Money::paise(19.99));
    same(-105, Money::paise('-1.05'));
    same(0, Money::paise(null));
});

test('paise to JSON, DECIMAL and text', static function (): void {
    same('299', json_encode(Money::rupees(29900)));
    same('19.99', json_encode(Money::rupees(1999)));
    same('-1.05', Money::decimal(-105));
    same('₹12,48,320', Money::format(124832000));
    same('₹999', Money::format(99900));
    same('₹1,000.50', Money::format(100050));
    same('-₹5', Money::format(-500));
});

test('percent rounds half up', static function (): void {
    same(1000, Money::percent(10000, 10));
    same(3, Money::percent(25, 10));
    same(1875, Money::percent(15000, '12.5'));
});

test('discount percent is never overstated', static function (): void {
    same(25, Money::discountPercent(39900, 29900));
    same(0, Money::discountPercent(29900, 29900));
    same(0, Money::discountPercent(0, 0));
});

test('GST is contained in the price', static function (): void {
    same(['taxable' => 10000, 'tax' => 1800], Money::splitGst(11800, 18));
    same(['taxable' => 28476, 'tax' => 1424], Money::splitGst(29900, '5.00'));
    same(['taxable' => 5000, 'tax' => 0], Money::splitGst(5000, 0));
    same(['cgst' => 713, 'sgst' => 712, 'igst' => 0], Money::splitTax(1425, true));
    same(['cgst' => 0, 'sgst' => 0, 'igst' => 1425], Money::splitTax(1425, false));
});

test('allocation adds up exactly', static function (): void {
    same([34, 33, 33], Money::allocate(100, [1, 1, 1]));
    same(['a' => 0, 'b' => 100], Money::allocate(100, ['a' => 0, 'b' => 5]));
    same([0, 0], Money::allocate(100, [0, 0]));
    mt_srand(7);
    for ($i = 0; $i < 300; $i++) {
        $weights = array_map(static fn (): int => mt_rand(0, 90000), range(1, mt_rand(1, 9)));
        $total = mt_rand(0, max(1, array_sum($weights)));
        $shares = Money::allocate($total, $weights);
        same(array_sum($weights) > 0 ? $total : 0, array_sum($shares));
        foreach ($shares as $k => $share) {
            check($share <= $weights[$k], 'a share exceeds its line');
        }
    }
});
