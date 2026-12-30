<?php
declare(strict_types=1);

namespace Gimt\Admin\Reports;

use Gimt\Admin\Common\DateRange;
use Gimt\Core\Db;
use Gimt\Support\Money;

/** AccountingReport in admin.ts. net_sales_ex_tax + shipping_income + GST = net sales of the sales report. */
final class AccountingReport
{
    private readonly Ledger $ledger;

    public function __construct(DateRange $range)
    {
        $this->ledger = new Ledger($range);
    }

    public function toArray(): array
    {
        $t = $this->ledger->totals;
        $goods = $t['goods'] - $t['tax'];
        $shipping = $t['net'] - $t['goods'];
        $grossProfit = $goods + $shipping - $t['cost'];

        [$from, $until] = $this->ledger->range->bounds();
        $expenses = array_map(Money::paise(...), Db::pairs(
            'SELECT category, SUM(amount) FROM expenses WHERE expense_date >= ? AND expense_date < ? GROUP BY category ORDER BY SUM(amount) DESC, category',
            [$from, $until],
        ));
        $vendors = array_map(Money::paise(...), Db::one(
            "SELECT (SELECT SUM(total) FROM purchases WHERE status = 'received' AND purchase_date >= ? AND purchase_date < ?) AS purchased,
                    (SELECT SUM(amount) FROM vendor_payouts WHERE paid_on >= ? AND paid_on < ?) AS paid,
                    (SELECT SUM(total) FROM purchases WHERE status = 'received' AND purchase_date < ?) AS purchased_ever,
                    (SELECT SUM(amount) FROM vendor_payouts WHERE paid_on < ?) AS paid_ever",
            [$from, $until, $from, $until, $until, $until],
        ));

        return [
            'net_sales_ex_tax' => Money::rupees($goods),
            'shipping_income' => Money::rupees($shipping),
            'cost_of_goods' => Money::rupees($t['cost']),
            'gross_profit' => Money::rupees($grossProfit),
            'expenses' => array_map(static fn (string $category, int $paise): array => ['category' => $category, 'amount' => Money::rupees($paise)], array_map('strval', array_keys($expenses)), $expenses),
            'expenses_total' => Money::rupees(array_sum($expenses)),
            'net_profit' => Money::rupees($grossProfit - array_sum($expenses)),
            'purchases_total' => Money::rupees($vendors['purchased']),
            'vendor_paid' => Money::rupees($vendors['paid']),
            // What is still owed at the end of the period, older bills included.
            'vendor_due' => Money::rupees($vendors['purchased_ever'] - $vendors['paid_ever']),
            'units_without_cost' => $t['units_without_cost'],
            'refunded_later' => $this->ledger->refundedLater(),
        ];
    }
}
