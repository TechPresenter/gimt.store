<?php
declare(strict_types=1);

namespace Gimt\Admin\Reports;

use DatePeriod;
use DateInterval;
use Gimt\Admin\Common\DateRange;
use Gimt\Admin\Common\Sales;
use Gimt\Core\Db;
use Gimt\Support\Format;
use Gimt\Support\Money;

/**
 * SalesReport in admin.ts. by_day, by_payment and by_state add up to net_sales; by_category and by_product show
 * goods only, so they add up to net_sales less delivery.
 */
final class SalesReport
{
    /** The dashboard shows this category on its own instead of under Books; so does the report. */
    private const SEPARATE_CATEGORY = 'competitive-exam-books';
    public const TOP_PRODUCTS = 100;

    private readonly Ledger $ledger;

    public function __construct(DateRange $range)
    {
        $this->ledger = new Ledger($range);
    }

    public function toArray(): array
    {
        $t = $this->ledger->totals;
        $products = $this->byProduct();
        return [
            'summary' => [
                'orders' => $t['orders'],
                'units' => $t['units'],
                'gross_sales' => Money::rupees($t['gross']),
                'discounts' => Money::rupees($t['discounts']),
                'shipping' => Money::rupees($t['shipping']),
                'refunds' => Money::rupees($t['refunds']),
                'net_sales' => Money::rupees($t['net']),
                'tax' => Money::rupees($t['tax']),
                'average_order' => $t['orders'] === 0 ? 0.0 : Money::rupees((int) round($t['net'] / $t['orders'])),
            ],
            'by_day' => $this->byDay(),
            'by_category' => $this->byCategory(),
            'by_product' => array_slice($products, 0, self::TOP_PRODUCTS),
            'product_count' => count($products),
            'by_payment' => $this->byOrder('o.payment_method', 'method'),
            'by_state' => $this->byOrder("COALESCE(o.ship_state, 'Digital orders')", 'state'),
            'refunded_later' => $this->ledger->refundedLater(),
        ];
    }

    /** Every day of the range, also those without sales. */
    private function byDay(): array
    {
        $rows = array_column(Db::all(
            'SELECT DATE(o.placed_at) AS day, COUNT(*) AS orders, SUM((SELECT SUM(' . Sales::LINE_UNITS . ') FROM order_items oi WHERE oi.order_id = o.id)) AS units, SUM(' . Sales::REVENUE . ') AS revenue
             FROM orders o WHERE ' . Ledger::PLACED_IN_RANGE . ' GROUP BY day',
            $this->ledger->range->bounds(),
        ), null, 'day');
        $days = [];
        foreach (new DatePeriod($this->ledger->range->from, new DateInterval('P1D'), $this->ledger->range->to, DatePeriod::INCLUDE_END_DATE) as $date) {
            $row = $rows[$date->format('Y-m-d')] ?? ['orders' => 0, 'units' => 0, 'revenue' => 0];
            $days[] = ['date' => $date->format('Y-m-d'), 'orders' => $row['orders'], 'units' => (int) $row['units'], 'revenue' => Format::money($row['revenue'])];
        }
        return $days;
    }

    /** @param string $expression SQL, never user input */
    private function byOrder(string $expression, string $name): array
    {
        return array_map(static fn (array $row): array => [$name => $row[$name], 'orders' => $row['orders'], 'revenue' => Format::money($row['revenue'])], Db::all(
            "SELECT $expression AS $name, COUNT(*) AS orders, SUM(" . Sales::REVENUE . ') AS revenue FROM orders o WHERE ' . Ledger::PLACED_IN_RANGE . " GROUP BY 1 ORDER BY revenue DESC, 1",
            $this->ledger->range->bounds(),
        ));
    }

    private function byCategory(): array
    {
        $rows = Db::all(
            "SELECT COALESCE(IF(c.slug = ?, c.name, COALESCE(parent.name, c.name)), 'Deleted products') AS name, SUM(" . Sales::LINE_UNITS . ') AS units, ' . Ledger::micro(Sales::LINE_REVENUE, 'micro') . '
             FROM ' . Ledger::LINES . ' LEFT JOIN products p ON p.id = oi.product_id LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN categories parent ON parent.id = c.parent_id
             WHERE ' . Ledger::PLACED_IN_RANGE . ' GROUP BY 1 ORDER BY micro DESC, 1',
            [self::SEPARATE_CATEGORY, ...$this->ledger->range->bounds()],
        );
        $revenue = Ledger::settle(array_column($rows, 'micro'), $this->ledger->totals['goods']);
        return array_map(static fn (array $row, int $paise): array => ['name' => $row['name'], 'units' => (int) $row['units'], 'revenue' => Money::rupees($paise)], $rows, $revenue);
    }

    /** All products sold, best first. Profit is without tax, and null while a cost price is missing. */
    public function byProduct(): array
    {
        $rows = Db::all(
            'SELECT COALESCE(oi.product_id, 0) AS id, MAX(oi.name) AS name, MAX(COALESCE(oi.sku, \'\')) AS sku, SUM(' . Sales::LINE_UNITS . ') AS units, ' . Ledger::micro(Sales::LINE_REVENUE, 'micro') . ', '
                . Ledger::micro(Ledger::LINE_TAX, 'tax') . ', SUM(' . Ledger::LINE_COST . ') AS cost, SUM(' . Ledger::UNITS_WITHOUT_COST . ') AS without_cost
             FROM ' . Ledger::LINES . ' WHERE ' . Ledger::PLACED_IN_RANGE . ' GROUP BY oi.product_id, IF(oi.product_id IS NULL, oi.sku, NULL) ORDER BY micro DESC, id',
            $this->ledger->range->bounds(),
        );
        $revenue = Ledger::settle(array_column($rows, 'micro'), $this->ledger->totals['goods']);
        $tax = Ledger::settle(array_column($rows, 'tax'), $this->ledger->totals['tax']);
        return array_map(static fn (array $row, int $paise, int $taxPaise): array => [
            'id' => (int) $row['id'], // COALESCE makes it a string
            'name' => $row['name'],
            'sku' => $row['sku'],
            'units' => (int) $row['units'],
            'revenue' => Money::rupees($paise),
            'profit' => $row['without_cost'] > 0 ? null : Money::rupees($paise - $taxPaise - Money::paise($row['cost'])),
        ], $rows, $revenue, $tax);
    }
}
