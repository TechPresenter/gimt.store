<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Support\Money;
use Gimt\Support\Pricing;
use Gimt\Support\Slug;
use Gimt\Support\Stock;

/** Writes checked input (ProductForm) to all product tables, one transaction per product. The caller refreshes search and caches. */
final class ProductWriter
{
    private const COLUMNS = [
        'type', 'is_book', 'is_combo', 'sku', 'name', 'subtitle', 'short_description', 'description', 'highlights', 'category_id', 'brand_id', 'vendor_id',
        'gst_rate', 'hsn_code', 'low_stock_threshold', 'max_per_order', 'weight_grams', 'image', 'status',
        'is_featured', 'is_bestseller', 'is_trending', 'is_new', 'is_returnable', 'seo_title', 'seo_description',
    ];

    public static function create(array $input, int $adminId): int
    {
        return Write::unique(ProductForm::UNIQUE, static fn (): int => Db::tx(static function () use ($input, $adminId): int {
            $id = Db::insert('products', self::columns($input) + [
                'slug' => $input['slug'] ?? Slug::unique('products', $input['name']),
                'published_at' => $input['status'] === 'active' ? date('Y-m-d H:i:s') : null,
            ]);
            self::relations($id, $input);
            if ($input['type'] === 'physical' && $input['stock_qty'] > 0) {
                Stock::adjust($id, $input['stock_qty'], 'opening', 'Opening stock', $adminId);
            }
            return $id;
        }));
    }

    /**
     * Stock is left alone. A new address leaves a redirect behind.
     *
     * @param array $before from ProductData
     */
    public static function update(array $before, array $input): void
    {
        Write::unique(ProductForm::UNIQUE, static fn (): mixed => Db::tx(static function () use ($before, $input): void {
            $id = $before['id'];
            $slug = Db::value('SELECT slug FROM products WHERE id = ? FOR UPDATE', [$id]) ?? throw ApiException::notFound('This product no longer exists.');
            $columns = self::columns($input) + ['slug' => $input['slug'] ?? Slug::unique('products', $input['name'], $id)];
            Pricing::watch([$id], static fn (): int => Db::update('products', $columns, ['id' => $id]));
            if ($input['status'] === 'active') {
                Db::exec('UPDATE products SET published_at = NOW() WHERE id = ? AND published_at IS NULL', [$id]);
            }
            ContentChange::moved("/product/$slug", "/product/{$columns['slug']}");
            self::relations($id, $input, $before);
        }));
    }

    private static function columns(array $input): array
    {
        return [
            'mrp' => Money::decimal(Money::paise($input['mrp'])),
            'price' => Money::decimal(Money::paise($input['price'])),
            'cost_price' => $input['cost_price'] === null ? null : Money::decimal(Money::paise($input['cost_price'])),
        ] + array_intersect_key($input, array_flip(self::COLUMNS));
    }

    /** Rewrites only the related rows that differ from $before. */
    private static function relations(int $id, array $input, ?array $before = null): void
    {
        if ($input['book'] !== ($before['book'] ?? null)) {
            Db::delete('product_books', ['product_id' => $id]);
            if ($input['book'] !== null) {
                Db::insert('product_books', ['product_id' => $id] + $input['book']);
            }
        }
        $items = array_map(static fn (array $item): array => ['product_id' => $item['product_id'], 'qty' => $item['qty']], $input['bundle_items']);
        $was = array_map(static fn (array $item): array => ['product_id' => $item['product_id'], 'qty' => $item['qty']], $before['bundle_items'] ?? []);
        self::replace('product_bundle_items', 'bundle_id', $id, $items, $was);
        self::replace('product_images', 'product_id', $id, $input['images'], $before['images'] ?? []);
        self::replace('product_specs', 'product_id', $id, $input['specs'], $before['specs'] ?? []);

        $authors = static fn (array $ids): array => array_map(static fn (int $author): array => ['author_id' => $author], $ids);
        self::replace('product_authors', 'product_id', $id, $authors($input['author_ids']), $authors($before['author_ids'] ?? []));

        if ($input['term_ids'] !== ($before['term_ids'] ?? [])) {
            Db::delete('product_terms', ['product_id' => $id]);
            Db::insertMany('product_terms', array_map(static fn (int $term): array => ['product_id' => $id, 'term_id' => $term], $input['term_ids']));
        }
    }

    /** An ordered list owned by the product. */
    private static function replace(string $table, string $key, int $id, array $rows, array $before): void
    {
        if ($rows === $before) {
            return;
        }
        Db::delete($table, [$key => $id]);
        Db::insertMany($table, array_map(static fn (array $row, int $i): array => [$key => $id] + $row + ['sort_order' => $i], $rows, array_keys($rows)));
    }
}
