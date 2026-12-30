<?php
declare(strict_types=1);

namespace Gimt\Admin\Reports;

use Gimt\Admin\Common\DateRange;
use Gimt\Admin\Common\Sales;
use Gimt\Core\Db;
use Gimt\Support\Money;
use Gimt\Support\Settings;

/** TaxReport in admin.ts: GST contained in the goods sold, less refunds, per rate and HSN code. */
final class TaxReport
{
    /**
     * Goods delivered in the seller's own state carry CGST and SGST; e-books without an address count as local.
     * Spelling differences ("Jammu & Kashmir") are ignored, as on the invoice (OrderView).
     */
    private const INTRA_STATE = "(o.ship_state IS NULL OR REGEXP_REPLACE(REPLACE(LOWER(o.ship_state), '&', 'and'), '[^a-z]', '') = ?)";

    private readonly Ledger $ledger;

    public function __construct(DateRange $range)
    {
        $this->ledger = new Ledger($range);
    }

    public function toArray(): array
    {
        $total = Ledger::micro(Sales::LINE_REVENUE, 'total');
        $state = preg_replace('/[^a-z]/', '', str_replace('&', 'and', mb_strtolower(Settings::get('seller.state'))));
        $rows = Db::all(
            "SELECT oi.gst_rate, oi.hsn_code, $total, " . Ledger::micro('IF(' . self::INTRA_STATE . ', ' . Ledger::LINE_TAX . ', 0)', 'intra') . ', '
                . Ledger::micro('IF(' . self::INTRA_STATE . ', 0, ' . Ledger::LINE_TAX . ')', 'inter') . '
             FROM ' . Ledger::LINES . ' WHERE ' . Ledger::PLACED_IN_RANGE . ' GROUP BY oi.gst_rate, oi.hsn_code ORDER BY oi.gst_rate, oi.hsn_code',
            [$state, $state, ...$this->ledger->range->bounds()],
        );
        $totals = Ledger::settle(array_column($rows, 'total'), $this->ledger->totals['goods']);
        $taxes = Ledger::settle([...array_column($rows, 'intra'), ...array_column($rows, 'inter')], $this->ledger->totals['tax']);
        $count = count($rows);

        $report = [];
        foreach ($rows as $i => $row) {
            [$intra, $inter] = [$taxes[$i], $taxes[$count + $i]];
            $split = Money::splitTax($intra, true);
            $report[] = [
                'gst_rate' => (float) $row['gst_rate'],
                'hsn_code' => $row['hsn_code'],
                'taxable' => Money::rupees($totals[$i] - $intra - $inter),
                'cgst' => Money::rupees($split['cgst']),
                'sgst' => Money::rupees($split['sgst']),
                'igst' => Money::rupees($inter),
                'total' => Money::rupees($totals[$i]),
            ];
        }
        return [
            'rows' => $report,
            'total_taxable' => Money::rupees($this->ledger->totals['goods'] - $this->ledger->totals['tax']),
            'total_tax' => Money::rupees($this->ledger->totals['tax']),
            'refunded_later' => $this->ledger->refundedLater(),
        ];
    }
}
