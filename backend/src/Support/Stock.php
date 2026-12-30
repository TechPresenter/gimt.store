<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\ApiException;
use Gimt\Core\Db;

/**
 * The only code that changes products.stock_qty. Every change locks the row, writes a stock_movements
 * entry and raises a low-stock notification when the threshold is crossed. Digital products are skipped:
 * they are always available.
 */
final class Stock
{
    /**
     * Locks product rows until the transaction ends, always in id order so that two checkouts cannot deadlock.
     *
     * @param list<int> $productIds
     * @return array<int, array> full product rows by id
     */
    public static function lock(array $productIds): array
    {
        $rows = Db::all('SELECT * FROM products WHERE id IN (' . Db::in($productIds) . ') ORDER BY id FOR UPDATE', array_values($productIds));
        return array_column($rows, null, 'id');
    }

    /** Can this product row (needs type and stock_qty) supply $qty? */
    public static function isAvailable(array $product, int $qty): bool
    {
        return $product['type'] === 'digital' || $product['stock_qty'] >= $qty;
    }

    /**
     * Takes stock for an order, all lines or none.
     *
     * @param array<int, int> $quantities product id => qty
     * @throws ApiException out_of_stock
     */
    public static function reserve(array $quantities, int $orderId): void
    {
        Db::tx(static function () use ($quantities, $orderId): void {
            $products = self::lock(array_keys($quantities));
            foreach ($quantities as $productId => $qty) {
                $product = $products[$productId] ?? throw ApiException::outOfStock('A product in your cart is no longer available.');
                if (!self::isAvailable($product, $qty)) {
                    throw ApiException::outOfStock($product['stock_qty'] > 0
                        ? "Only {$product['stock_qty']} left of {$product['name']}."
                        : "{$product['name']} is out of stock.");
                }
                self::apply($product, -$qty, 'sale', 'order', $orderId, null, null);
            }
        });
    }

    /**
     * Puts stock back. The caller makes sure it happens once (orders.stock_released).
     *
     * @param array<int, int> $quantities product id => qty; deleted products are skipped
     * @param 'cancel'|'return' $type
     */
    public static function release(array $quantities, int $orderId, string $type = 'cancel', ?string $note = null, ?int $userId = null): void
    {
        Db::tx(static function () use ($quantities, $orderId, $type, $note, $userId): void {
            foreach (self::lock(array_keys($quantities)) as $productId => $product) {
                self::apply($product, $quantities[$productId], $type, $type === 'return' ? 'return' : 'order', $orderId, $note, $userId);
            }
        });
    }

    /**
     * A signed change made by staff or a purchase. Returns the new balance.
     *
     * @param 'opening'|'purchase'|'adjustment'|'damage' $type
     */
    public static function adjust(int $productId, int $change, string $type, ?string $note = null, ?int $userId = null, ?string $refType = null, ?int $refId = null): int
    {
        return Db::tx(static function () use ($productId, $change, $type, $note, $userId, $refType, $refId): int {
            $product = self::lock([$productId])[$productId] ?? throw ApiException::notFound('This product no longer exists.');
            if ($product['type'] === 'digital') {
                throw ApiException::conflict('Digital products do not carry stock.');
            }
            if ($product['stock_qty'] + $change < 0) {
                throw ApiException::conflict("Only {$product['stock_qty']} in stock, so " . abs($change) . ' cannot be removed.');
            }
            return self::apply($product, $change, $type, $refType, $refId, $note, $userId);
        });
    }

    /** Sets an exact balance (stock count). Returns it. */
    public static function set(int $productId, int $balance, string $type = 'adjustment', ?string $note = null, ?int $userId = null): int
    {
        return Db::tx(static function () use ($productId, $balance, $type, $note, $userId): int {
            $product = self::lock([$productId])[$productId] ?? throw ApiException::notFound('This product no longer exists.');
            return self::adjust($productId, $balance - $product['stock_qty'], $type, $note, $userId);
        });
    }

    private static function apply(array $product, int $change, string $type, ?string $refType, ?int $refId, ?string $note, ?int $userId): int
    {
        $before = $product['stock_qty'];
        if ($product['type'] === 'digital' || $change === 0) {
            return $before;
        }
        $after = $before + $change;
        // updated_at drives the sitemap's lastmod; stock changes are not content changes.
        Db::exec('UPDATE products SET stock_qty = ?, updated_at = updated_at WHERE id = ?', [$after, $product['id']]);
        Db::insert('stock_movements', [
            'product_id' => $product['id'],
            'type' => $type,
            'qty' => $change,
            'balance_after' => $after,
            'ref_type' => $refType,
            'ref_id' => $refId,
            'note' => $note,
            'user_id' => $userId,
        ]);
        $crossed = static fn (int $level): bool => $before > $level && $after <= $level;
        if ($crossed(0) || $crossed($product['low_stock_threshold'])) {
            Notifier::lowStock($product, $after);
        }
        if ($before <= 0 && $after > 0 && $type !== 'opening') {
            Hooks::fire('product.restocked', $product['id']);
        }
        return $after;
    }
}
