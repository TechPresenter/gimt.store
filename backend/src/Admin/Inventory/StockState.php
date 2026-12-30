<?php
declare(strict_types=1);

namespace Gimt\Admin\Inventory;

/** The three stock states of a physical product. The SQL alias p = products is fixed. */
final class StockState
{
    public const SQL = [
        'in' => "p.type = 'physical' AND p.stock_qty > GREATEST(p.low_stock_threshold, 0)",
        'low' => "p.type = 'physical' AND p.stock_qty BETWEEN 1 AND p.low_stock_threshold",
        'out' => "p.type = 'physical' AND p.stock_qty <= 0",
    ];

    public static function of(int $qty, int $threshold): string
    {
        return $qty <= 0 ? 'out' : ($qty <= $threshold ? 'low' : 'in');
    }
}
