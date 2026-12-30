<?php
declare(strict_types=1);

namespace Gimt\Admin\Reports;

use Gimt\Admin\Common\DateRange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;

/** /admin/reports/*: every report takes ?from=&to= and gives a file with ?format=csv. */
final class ReportController
{
    private const TERMS = 50;

    public function sales(Request $request): Response
    {
        $range = DateRange::fromRequest($request);
        if (!self::wantsFile($request)) {
            return Response::json((new SalesReport($range))->toArray());
        }
        $section = $request->enum('section', ['by_day', 'by_category', 'by_product', 'by_payment', 'by_state']);
        if ($section === null) {
            return self::orderRegister($request);
        }
        $report = new SalesReport($range);
        $rows = $section === 'by_product' ? $report->byProduct() : $report->toArray()[$section];
        return Response::csv(self::filename("sales-$section", $range), array_map(self::heading(...), array_keys($rows[0] ?? [])), self::cells($rows));
    }

    public function tax(Request $request): Response
    {
        $range = DateRange::fromRequest($request);
        $report = (new TaxReport($range))->toArray();
        if (!self::wantsFile($request)) {
            return Response::json($report);
        }
        $rows = array_map(static fn (array $row): array => ['hsn_code' => $row['hsn_code'] ?? ''] + $row, $report['rows']);
        $sum = static fn (string $column): float => round(array_sum(array_column($rows, $column)), 2);
        $rows[] = ['gst_rate' => 'Total', 'hsn_code' => '', 'taxable' => $report['total_taxable'], 'cgst' => $sum('cgst'), 'sgst' => $sum('sgst'), 'igst' => $sum('igst'), 'total' => $sum('total')];
        $columns = ['gst_rate' => 'GST rate %', 'hsn_code' => 'HSN code', 'taxable' => 'Taxable value', 'cgst' => 'CGST', 'sgst' => 'SGST', 'igst' => 'IGST', 'total' => 'Total with GST'];
        return Response::csv(self::filename('gst', $range), array_values($columns), self::cells(array_map(
            static fn (array $row): array => array_map(static fn (string $column): mixed => $row[$column], array_combine(array_keys($columns), array_keys($columns))),
            $rows,
        )));
    }

    public function accounting(Request $request): Response
    {
        $range = DateRange::fromRequest($request);
        $report = (new AccountingReport($range))->toArray();
        if (!self::wantsFile($request)) {
            return Response::json($report);
        }
        $rows = [
            ['Net sales without GST', $report['net_sales_ex_tax']],
            ['Delivery and handling income', $report['shipping_income']],
            ['Cost of goods sold', -$report['cost_of_goods']],
            ['Gross profit', $report['gross_profit']],
            ...array_map(static fn (array $expense): array => ["Expense: {$expense['category']}", -$expense['amount']], $report['expenses']),
            ['Net profit', $report['net_profit']],
            ['Purchases received', $report['purchases_total']],
            ['Paid to vendors', $report['vendor_paid']],
            ['Due to vendors at the end of the period', $report['vendor_due']],
            ['Units sold without a cost price', $report['units_without_cost']],
        ];
        return Response::csv(self::filename('accounting', $range), ['Item', 'Amount'], self::cells($rows));
    }

    /** Search terms last used in the period; the store keeps one running count per term. */
    public function search(Request $request): Response
    {
        $range = DateRange::fromRequest($request);
        $terms = 'SELECT term, hits, last_results AS results FROM search_queries WHERE last_searched_at >= ? AND last_searched_at < ?';
        if (self::wantsFile($request)) {
            return Response::csv(self::filename('search-terms', $range), ['Search term', 'Searches', 'Results'], Db::all("$terms ORDER BY hits DESC, term LIMIT 10000", $range->bounds()));
        }
        $top = static fn (string $condition): array => Db::all("$terms AND $condition ORDER BY hits DESC, term LIMIT " . self::TERMS, $range->bounds());
        return Response::json([
            'top_terms' => $top('1'),
            'no_result_terms' => array_map(static fn (array $row): array => ['term' => $row['term'], 'hits' => $row['hits']], $top('last_results = 0')),
        ]);
    }

    /** One line per order; the net column adds up to the net sales of the report. */
    private static function orderRegister(Request $request): Response
    {
        $range = DateRange::fromRequest($request);
        return ListQuery::from($request)
            ->where(Ledger::PLACED_IN_RANGE, $range->bounds())
            ->sort(['placed' => 'o.placed_at, o.id'], 'placed')
            ->csv(
                self::filename('sales', $range),
                ['Date', 'Order', 'Invoice', 'Customer', 'GSTIN', 'State', 'Payment', 'Status', 'Units', 'Gross sales', 'Discount', 'Delivery and handling', 'Refunds', 'Net sales'],
                'DATE(o.placed_at) AS day, o.order_number, o.invoice_number, o.contact_name, o.gstin, o.ship_state, o.payment_method, o.status,
                 (SELECT SUM(oi.qty) FROM order_items oi WHERE oi.order_id = o.id) AS units, o.subtotal, o.coupon_discount, o.shipping_total + o.cod_fee AS delivery,
                 o.refunded_total, o.grand_total - o.refunded_total AS net',
                'orders o',
                array_values(...),
            );
    }

    private static function wantsFile(Request $request): bool
    {
        return $request->query('format') === 'csv';
    }

    private static function filename(string $name, DateRange $range): string
    {
        ['from' => $from, 'to' => $to] = $range->toArray();
        return "$name-$from-to-$to.csv";
    }

    /** Amounts always with two decimals. */
    private static function cells(array $rows): array
    {
        return array_map(static fn (array $row): array => array_map(static fn (mixed $value): mixed => is_float($value) ? number_format($value, 2, '.', '') : $value, $row), $rows);
    }

    private static function heading(string $column): string
    {
        return ucfirst(str_replace('_', ' ', $column));
    }
}
