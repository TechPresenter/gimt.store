<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Db;

/**
 * Builds ProductCard arrays (api.ts) with two queries, whatever the number of products.
 * SQL fragments may use p (products), c (leaf category), b (brand), dl (active deal) and Pricing::PRICE.
 */
final class ProductCards
{
    /** Use the same FROM for facets and counts so every number agrees with the list. */
    public const FROM = 'products p JOIN categories c ON c.id = p.category_id LEFT JOIN brands b ON b.id = p.brand_id ' . Pricing::DEALS;

    /** What shoppers may see. Hiding a parent category hides the products below it; switching e-books off hides all digital ones. */
    public const VISIBLE = "p.status = 'active' AND c.is_active = 1 AND (c.parent_id IS NULL OR c.parent_id IN (SELECT id FROM categories WHERE is_active = 1))
        AND (p.type = 'physical' OR NOT EXISTS (SELECT 1 FROM feature_switches WHERE feature_key = 'ebooks' AND is_on = 0))";

    private const COLUMNS = 'p.id, p.type, p.is_book, p.is_combo, p.name, p.subtitle, p.slug, p.image, p.mrp, ' . Pricing::PRICE . ' AS effective_price,
        dl.deal_ends_at, p.stock_qty, p.low_stock_threshold, p.max_per_order, p.rating_avg, p.rating_count, p.is_bestseller, p.is_new,
        p.category_id, c.name AS category_name, c.slug AS category_slug, b.name AS brand_name, b.slug AS brand_slug';

    /**
     * Visible products matching a WHERE fragment:
     * find('p.is_trending = 1 AND p.category_id IN (?, ?)', [3, 4], 'p.sold_count DESC', 12)
     *
     * @return list<array>
     */
    public static function find(string $where = '1', array $params = [], string $order = 'p.id DESC', int $limit = 24, int $offset = 0): array
    {
        return self::build(Db::all(
            'SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE ' . self::VISIBLE . " AND ($where) ORDER BY $order LIMIT $limit OFFSET $offset",
            $params,
        ));
    }

    /** How many visible products match the same fragment. */
    public static function count(string $where = '1', array $params = []): int
    {
        return Db::value('SELECT COUNT(*) FROM ' . self::FROM . ' WHERE ' . self::VISIBLE . " AND ($where)", $params);
    }

    /**
     * Cards in the order of $ids; missing products are skipped.
     *
     * @param list<int> $ids
     * @param bool $visibleOnly false keeps drafts and archived products (carts, order history)
     * @return list<array>
     */
    public static function byIds(array $ids, bool $visibleOnly = true): array
    {
        $ids = array_values(array_unique(array_map('intval', $ids)));
        $rows = Db::all(
            'SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE p.id IN (' . Db::in($ids) . ')' . ($visibleOnly ? ' AND ' . self::VISIBLE : ''),
            $ids,
        );
        $cards = array_column(self::build($rows), null, 'id');
        return array_values(array_filter(array_map(static fn (int $id): ?array => $cards[$id] ?? null, $ids)));
    }

    /** @return list<array> */
    private static function build(array $rows): array
    {
        $ids = array_column($rows, 'id');
        $authors = [];
        foreach ($ids === [] ? [] : Db::all(
            'SELECT pa.product_id, a.name FROM product_authors pa JOIN authors a ON a.id = pa.author_id
             WHERE pa.product_id IN (' . Db::in($ids) . ') ORDER BY pa.product_id, pa.sort_order, a.name',
            $ids,
        ) as $author) {
            $authors[$author['product_id']][] = $author['name'];
        }

        [$rated, $counted] = [Features::on('reviews'), Features::on('stock_notice')];
        return array_map(static function (array $row) use ($authors, $rated, $counted): array {
            $digital = $row['type'] === 'digital';
            $stock = $row['stock_qty'];
            [$mrp, $price] = [Money::paise($row['mrp']), Money::paise($row['effective_price'])];
            return [
                'id' => $row['id'],
                'type' => $row['type'],
                'is_book' => (bool) $row['is_book'],
                'is_combo' => (bool) $row['is_combo'],
                'name' => $row['name'],
                'subtitle' => $row['subtitle'],
                'slug' => $row['slug'],
                'image' => $row['image'],
                'mrp' => Money::rupees(max($mrp, $price)),
                'price' => Money::rupees($price),
                'discount_percent' => Money::discountPercent($mrp, $price),
                'deal_ends_at' => Format::iso($row['deal_ends_at']),
                'in_stock' => $digital || $stock > 0,
                'low_stock_left' => $counted && !$digital && $stock > 0 && $stock <= $row['low_stock_threshold'] ? $stock : null,
                'max_per_order' => $digital ? 1 : $row['max_per_order'], // one licence per customer
                'rating_avg' => $rated ? (float) $row['rating_avg'] : 0.0,
                'rating_count' => $rated ? $row['rating_count'] : 0,
                'is_bestseller' => (bool) $row['is_bestseller'],
                'is_new' => (bool) $row['is_new'],
                'brand' => $row['brand_name'] === null ? null : ['name' => $row['brand_name'], 'slug' => $row['brand_slug']],
                'authors' => $authors[$row['id']] ?? [],
                'category' => ['name' => $row['category_name'], 'slug' => $row['category_slug'], 'url' => CategoryTree::url($row['category_id'])],
            ];
        }, $rows);
    }
}
