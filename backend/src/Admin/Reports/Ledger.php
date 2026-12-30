<?php
declare(strict_types=1);

namespace Gimt\Admin\Reports;

use Gimt\Admin\Common\DateRange;
use Gimt\Admin\Common\Sales;
use Gimt\Core\Db;
use Gimt\Support\Format;
use Gimt\Support\Money;

/**
 * The sums behind every report, in paise. A sale is what Sales::COUNTED says, dated by placed_at. Refunds reduce
 * the lines, tax and delivery of their order in proportion, so all reports show the same net figures:
 * goods + delivery = net sales, and goods - tax = net sales without tax.
 */
final class Ledger
{
    public const PLACED_IN_RANGE = Sales::COUNTED . ' AND o.placed_at >= ? AND o.placed_at < ?';
    public const LINES = 'orders o JOIN order_items oi ON oi.order_id = o.id';
    /** GST contained in a line, less its share of the order's refunds. */
    public const LINE_TAX = 'COALESCE(oi.tax_amount * (o.grand_total - o.refunded_total) / NULLIF(o.grand_total, 0), 0)';
    public const LINE_COST = 'COALESCE(oi.cost_price, 0) * ' . Sales::LINE_UNITS;
    public const UNITS_WITHOUT_COST = 'IF(oi.cost_price IS NULL, ' . Sales::LINE_UNITS . ', 0)';

    private const MICRO = 10_000; // millionths of a rupee in one paisa

    /** @var array<string, int> */
    public readonly array $totals;

    public function __construct(public readonly DateRange $range)
    {
        $orders = Db::one(
            'SELECT COUNT(*) AS orders, SUM(o.subtotal) AS gross, SUM(o.coupon_discount) AS discounts, SUM(o.shipping_total + o.cod_fee) AS shipping,
                    SUM(o.refunded_total) AS refunds, SUM(' . Sales::REVENUE . ') AS net
             FROM orders o WHERE ' . self::PLACED_IN_RANGE,
            $range->bounds(),
        );
        $lines = Db::one(
            'SELECT SUM(' . Sales::LINE_UNITS . ') AS units, ROUND(SUM(' . Sales::LINE_REVENUE . '), 2) AS goods, ROUND(SUM(' . self::LINE_TAX . '), 2) AS tax,
                    SUM(' . self::LINE_COST . ') AS cost, SUM(' . self::UNITS_WITHOUT_COST . ') AS units_without_cost
             FROM ' . self::LINES . ' WHERE ' . self::PLACED_IN_RANGE,
            $range->bounds(),
        );
        $this->totals = [
            'orders' => $orders['orders'],
            'units' => (int) $lines['units'],
            'units_without_cost' => (int) $lines['units_without_cost'],
        ] + array_map(Money::paise(...), array_diff_key($orders + $lines, ['orders' => 1, 'units' => 1, 'units_without_cost' => 1]));
    }

    /** Refunds are booked to the sale, so one paid after the period changes figures that somebody may have filed already. */
    public function refundedLater(): float
    {
        return Format::money(Db::value(
            "SELECT COALESCE(SUM(r.amount), 0) FROM refunds r JOIN orders o ON o.id = r.order_id WHERE r.status = 'success' AND " . self::PLACED_IN_RANGE . ' AND r.created_at >= ?',
            [...$this->range->bounds(), $this->range->bounds()[1]],
        ));
    }

    /** Selects an amount as exact millionths of a rupee, for settle(). */
    public static function micro(string $expression, string $alias): string
    {
        return "CAST(ROUND(COALESCE(SUM($expression), 0) * 1000000) AS SIGNED) AS $alias";
    }

    /**
     * Rounds group sums to paise so that they add up to the total exactly (largest remainder).
     *
     * @param array<array-key, int> $micro
     * @return array<array-key, int>
     */
    public static function settle(array $micro, int $total): array
    {
        $paise = array_map(static fn (int $amount): int => intdiv($amount, self::MICRO), $micro);
        $remainders = array_map(static fn (int $amount): int => $amount % self::MICRO, $micro);
        arsort($remainders);
        foreach (array_slice(array_keys($remainders), 0, max(0, $total - array_sum($paise))) as $key) {
            $paise[$key]++;
        }
        return $paise;
    }
}
