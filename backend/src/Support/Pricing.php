<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Db;

/**
 * The one definition of "effective price": the active deal's price, else products.price.
 * Every query that shows, filters, sorts or charges a price joins DEALS and reads PRICE.
 * The aliases are fixed: p = products, dl = the product's active deal.
 */
final class Pricing
{
    /** One row per product with an active deal (the cheapest). A daily deal counts down to midnight. */
    public const DEALS = "LEFT JOIN (
        SELECT product_id, deal_id, deal_price, deal_ends_at FROM (
            SELECT product_id, id AS deal_id, deal_price,
                   IF(renews_daily, LEAST(ends_at, CAST(CURDATE() + INTERVAL 1 DAY AS DATETIME)), ends_at) AS deal_ends_at,
                   ROW_NUMBER() OVER (PARTITION BY product_id ORDER BY deal_price, ends_at DESC) AS place
            FROM deals WHERE is_active = 1 AND starts_at <= NOW() AND ends_at > NOW()
        ) ranked_deals WHERE place = 1
    ) dl ON dl.product_id = p.id";

    public const PRICE = 'COALESCE(dl.deal_price, p.price)';

    /** Whole percent off MRP, rounded down, 0 when there is no discount. */
    public const DISCOUNT_PERCENT = 'IF(p.mrp > COALESCE(dl.deal_price, p.price), FLOOR((p.mrp - COALESCE(dl.deal_price, p.price)) * 100 / p.mrp), 0)';

    /**
     * Current prices in paise, keyed by product id. In checkout, call it after Stock::lock().
     *
     * @param list<int> $productIds
     * @return array<int, array{mrp: int, price: int, deal_id: ?int, deal_ends_at: ?string}>
     */
    public static function forProducts(array $productIds): array
    {
        $prices = [];
        $rows = Db::all(
            'SELECT p.id, p.mrp, ' . self::PRICE . ' AS price, dl.deal_id, dl.deal_ends_at
             FROM products p ' . self::DEALS . ' WHERE p.id IN (' . Db::in($productIds) . ')',
            $productIds,
        );
        foreach ($rows as $row) {
            $prices[$row['id']] = [
                'mrp' => Money::paise($row['mrp']),
                'price' => Money::paise($row['price']),
                'deal_id' => $row['deal_id'],
                'deal_ends_at' => $row['deal_ends_at'],
            ];
        }
        return $prices;
    }

    /**
     * Runs a change to prices or deals and fires product.price_changed for every product customers now pay a different
     * price for. A deal that starts or ends by the clock is not a change.
     *
     * @param list<int> $productIds
     */
    public static function watch(array $productIds, callable $change): mixed
    {
        $before = self::forProducts($productIds);
        $result = $change();
        foreach (self::forProducts($productIds) as $id => ['price' => $price]) {
            if (isset($before[$id]) && $before[$id]['price'] !== $price) {
                Hooks::fire('product.price_changed', $id, $before[$id]['price'], $price);
            }
        }
        return $result;
    }
}
