<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Support\Format;

/** Loads AdminProduct (admin.ts) for one product or many, always with the same few queries. */
final class ProductData
{
    public const BOOK_FIELDS = ['isbn13', 'isbn10', 'edition', 'language', 'pages', 'binding', 'publication_year'];
    public const FLAGS = ['is_book', 'is_combo', 'is_featured', 'is_bestseller', 'is_trending', 'is_new', 'is_returnable'];

    public static function one(int $id): array
    {
        return self::many([$id])[$id] ?? throw ApiException::notFound('This product no longer exists.');
    }

    /**
     * @param list<int> $ids
     * @return array<int, array> AdminProduct by id
     */
    public static function many(array $ids): array
    {
        $in = Db::in($ids);
        $group = static function (string $sql, callable $shape) use ($ids): array {
            $grouped = [];
            foreach (Db::all($sql, $ids) as $row) {
                $grouped[$row['product_id']][] = $shape($row);
            }
            return $grouped;
        };
        $id = static fn (array $row): int => $row['id'];
        $authors = $group("SELECT product_id, author_id AS id FROM product_authors WHERE product_id IN ($in) ORDER BY sort_order, author_id", $id);
        $terms = $group("SELECT product_id, term_id AS id FROM product_terms WHERE product_id IN ($in) ORDER BY term_id", $id);
        $images = $group("SELECT product_id, path, alt FROM product_images WHERE product_id IN ($in) ORDER BY sort_order, id", static fn (array $r): array => ['path' => $r['path'], 'alt' => $r['alt']]);
        $specs = $group("SELECT product_id, label, value FROM product_specs WHERE product_id IN ($in) ORDER BY sort_order, id", static fn (array $r): array => ['label' => $r['label'], 'value' => $r['value']]);
        $bundles = $group(
            "SELECT i.bundle_id AS product_id, i.product_id AS item_id, i.qty, p.name FROM product_bundle_items i JOIN products p ON p.id = i.product_id
             WHERE i.bundle_id IN ($in) ORDER BY i.sort_order, i.product_id",
            static fn (array $r): array => ['product_id' => $r['item_id'], 'qty' => $r['qty'], 'name' => $r['name']],
        );
        $files = $group('SELECT ' . DigitalFiles::COLUMNS . ' FROM ' . DigitalFiles::FROM . " WHERE f.product_id IN ($in) ORDER BY f.sort_order, f.id", DigitalFiles::shape(...));

        $products = [];
        foreach (Db::all(
            'SELECT p.*, ' . implode(', ', array_map(static fn (string $f): string => "pb.$f", self::BOOK_FIELDS)) . "
             FROM products p LEFT JOIN product_books pb ON pb.product_id = p.id WHERE p.id IN ($in)",
            $ids,
        ) as $row) {
            $products[$row['id']] = [
                'id' => $row['id'],
                'url' => "/product/{$row['slug']}",
                'type' => $row['type'],
                'sku' => $row['sku'],
                'name' => $row['name'],
                'slug' => $row['slug'],
                'subtitle' => $row['subtitle'],
                'short_description' => $row['short_description'],
                'description' => $row['description'],
                'highlights' => Format::json($row['highlights']),
                'category_id' => $row['category_id'],
                'brand_id' => $row['brand_id'],
                'vendor_id' => $row['vendor_id'],
                'mrp' => Format::money($row['mrp']),
                'price' => Format::money($row['price']),
                'cost_price' => Format::money($row['cost_price']),
                'gst_rate' => (float) $row['gst_rate'],
                'hsn_code' => $row['hsn_code'],
                'stock_qty' => $row['stock_qty'],
                'low_stock_threshold' => $row['low_stock_threshold'],
                'max_per_order' => $row['max_per_order'],
                'weight_grams' => $row['weight_grams'],
                'image' => $row['image'],
                'images' => $images[$row['id']] ?? [],
                'specs' => $specs[$row['id']] ?? [],
                'status' => $row['status'],
                'book' => $row['is_book'] ? array_intersect_key($row, array_flip(self::BOOK_FIELDS)) : null,
                'author_ids' => $authors[$row['id']] ?? [],
                'term_ids' => $terms[$row['id']] ?? [],
                'bundle_items' => $bundles[$row['id']] ?? [],
                'seo_title' => $row['seo_title'],
                'seo_description' => $row['seo_description'],
                'sold_count' => $row['sold_count'],
                'view_count' => $row['view_count'],
                'rating_avg' => (float) $row['rating_avg'],
                'rating_count' => $row['rating_count'],
                'digital_files' => $files[$row['id']] ?? [],
                'created_at' => Format::iso($row['created_at']),
                'updated_at' => Format::iso($row['updated_at']),
            ] + array_map('boolval', array_intersect_key($row, array_flip(self::FLAGS)));
        }
        return $products;
    }
}
