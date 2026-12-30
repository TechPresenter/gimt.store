<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Gimt\Core\Db;
use RuntimeException;

/**
 * Explains the stock of every product: an opening balance and one movement per purchase, sale, cancellation
 * and return, so that the last balance is the stock the catalogue starts with.
 */
final class StockLedger
{
    /** Returned goods that cannot be sold again. */
    private const DAMAGED = ['Damaged or defective', 'Pages or parts are missing'];

    /** product_id, type, qty, ref_type, ref_id, note, user_id, created_at */
    private const MOVEMENTS = "
        SELECT i.product_id, 'purchase' AS type, i.qty, 'purchase' AS ref_type, p.id AS ref_id, CONCAT('Purchase ', p.purchase_number) AS note, p.user_id, p.received_at AS created_at
        FROM purchase_items i JOIN purchases p ON p.id = i.purchase_id WHERE p.status = 'received'
        UNION ALL
        SELECT i.product_id, 'sale', -i.qty, 'order', o.id, NULL, NULL, o.created_at
        FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.type = 'physical'
        UNION ALL
        SELECT i.product_id, 'cancel', i.qty, 'order', o.id, NULL, NULL, o.cancelled_at
        FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.type = 'physical' AND o.stock_released = 1
        UNION ALL
        SELECT i.product_id, 'return', r.qty, 'return', r.order_id, CONCAT('Return ', r.id), e.user_id, e.created_at
        FROM return_requests r JOIN order_items i ON i.id = r.order_item_id
        JOIN order_events e ON e.order_id = r.order_id AND e.status = 'return_received'
        WHERE r.status IN ('received', 'refunded') AND r.reason NOT IN (?, ?)
        ORDER BY created_at, type DESC, ref_id";

    public static function run(): string
    {
        $changes = Db::all(self::MOVEMENTS, self::DAMAGED);
        $totals = [];
        foreach ($changes as $change) {
            $totals[$change['product_id']] = ($totals[$change['product_id']] ?? 0) + $change['qty'];
        }
        $balances = [];
        $rows = [];
        foreach (Db::all("SELECT id, stock_qty, published_at FROM products WHERE type = 'physical' ORDER BY published_at, id") as $product) {
            $opening = $product['stock_qty'] - ($totals[$product['id']] ?? 0);
            $balances[$product['id']] = $opening;
            if ($opening !== 0) {
                $rows[] = [
                    'product_id' => $product['id'], 'type' => 'opening', 'qty' => $opening, 'ref_type' => null, 'ref_id' => null,
                    'note' => 'Opening stock', 'user_id' => null, 'created_at' => $product['published_at'], 'balance_after' => $opening,
                ];
            }
        }
        foreach ($changes as $change) {
            $balance = $balances[$change['product_id']] += $change['qty'];
            if ($balance < 0) {
                throw new RuntimeException("The demo orders sell more of product {$change['product_id']} than there is.");
            }
            $rows[] = $change + ['balance_after' => $balance];
        }
        usort($rows, static fn (array $a, array $b): int => $a['created_at'] <=> $b['created_at']);
        Db::insertMany('stock_movements', $rows);
        return count($rows) . ' movements';
    }
}
