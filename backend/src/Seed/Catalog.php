<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\HtmlSanitizer;
use Gimt\Support\Money;
use Gimt\Support\Search\SearchIndexer;
use Gimt\Support\Slug;
use RuntimeException;

/** Products with books, authors, terms, specifications and bundles. StockLedger explains their stock afterwards. */
final class Catalog
{
    private const FLAGS = ['bestseller', 'featured', 'trending', 'new'];
    /** Cost price as a share of the selling price, in percent. */
    private const COST = [55, 75];

    public static function run(): string
    {
        $dice = new Dice(319);
        $products = Data::products();
        $categories = Db::all('SELECT c.id, c.slug, p.slug AS parent FROM categories c JOIN categories p ON p.id = c.parent_id');
        $categories = array_column($categories, null, 'slug');
        $brands = Db::pairs('SELECT slug, id FROM brands');
        [$bookVendor, $goodsVendor] = Db::column("SELECT id FROM vendors WHERE status = 'approved' ORDER BY id");

        $rows = $slugs = [];
        foreach ($products as $product) {
            $slug = Slug::make($product['name'], strtolower($product['sku']));
            if (isset($slugs[$slug])) {
                throw new RuntimeException("Two products are called \"{$product['name']}\"");
            }
            $slugs[$slug] = true;
            $category = $categories[$product['category']];
            $flags = $product['flags'] ?? [];
            $isNew = in_array('new', $flags, true);
            $published = date('Y-m-d H:i:s', strtotime('today -' . ($isNew ? $dice->int(4, 28) : $dice->int(70, 360)) . ' days') + $dice->int(9 * 60, 18 * 60) * 60);
            $isOwn = str_starts_with($product['brand'] ?? '', 'gimt-');
            $rows[] = [
                'type' => $product['type'] ?? 'physical',
                'is_book' => $product['is_book'] ?? false,
                'is_combo' => $product['is_combo'] ?? false,
                'sku' => $product['sku'],
                'name' => $product['name'],
                'slug' => $slug,
                'subtitle' => $product['subtitle'] ?? null,
                'short_description' => $product['short'],
                'description' => HtmlSanitizer::clean($product['description']),
                'highlights' => $product['highlights'],
                'category_id' => $category['id'],
                'brand_id' => $product['brand'] === null ? null : $brands[$product['brand']],
                'vendor_id' => $isOwn ? null : ($category['parent'] === 'books-textbooks' ? $bookVendor : $goodsVendor),
                'mrp' => $product['mrp'],
                'price' => $product['price'],
                'cost_price' => intdiv(Money::percent(Money::paise($product['price']), $dice->int(...self::COST)), 100),
                'gst_rate' => $product['gst'],
                'hsn_code' => $product['hsn'],
                'stock_qty' => $product['stock'] ?? 0,
                'weight_grams' => $product['weight'] ?? 0,
                'is_returnable' => ($product['type'] ?? 'physical') === 'physical',
                'sold_count' => $product['sold'],
                'view_count' => $product['sold'] * $dice->int(6, 14),
                'rating_avg' => $product['rating'][0],
                'rating_count' => $product['rating'][1],
                'rating_is_demo' => true,
                'is_demo' => true,
                'published_at' => $published,
                'created_at' => $published,
                'updated_at' => $published,
            ] + array_combine(array_map(static fn (string $flag): string => "is_$flag", self::FLAGS), array_map(static fn (string $flag): bool => in_array($flag, $flags, true), self::FLAGS));
        }
        Db::insertMany('products', $rows);

        $ids = Db::pairs('SELECT sku, id FROM products');
        self::details($products, $ids);
        SearchIndexer::update(array_values($ids));
        return count($products) . ' products';
    }

    /** Uses the drawings of tools/product-art for products that have no picture yet. */
    public static function attachImages(): void
    {
        foreach (Db::pairs('SELECT id, sku FROM products WHERE is_demo = 1 AND image IS NULL') as $id => $sku) {
            $path = 'products/' . strtolower($sku) . '.webp';
            if (is_file(Config::media($path))) {
                Db::exec('UPDATE products SET image = ?, updated_at = updated_at WHERE id = ?', [$path, $id]);
                Db::exec('UPDATE order_items SET image = ? WHERE product_id = ? AND image IS NULL', [$path, $id]);
            }
        }
    }

    /** @param array<string, int> $ids sku => product id */
    private static function details(array $products, array $ids): void
    {
        $terms = Db::pairs("SELECT CONCAT(type, ':', slug), id FROM terms");
        $authors = Db::pairs('SELECT name, id FROM authors');
        $rows = ['product_books' => [], 'product_authors' => [], 'product_terms' => [], 'product_specs' => [], 'product_bundle_items' => []];
        foreach ($products as $product) {
            $id = $ids[$product['sku']];
            if (isset($product['book'])) {
                $book = $product['book'];
                $rows['product_books'][] = [
                    'product_id' => $id,
                    'isbn13' => $book['isbn13'] ?? null,
                    'edition' => $book['edition'] ?? null,
                    'language' => $book['language'] ?? null,
                    'pages' => $book['pages'] ?? null,
                    'binding' => $book['binding'] ?? null,
                    'publication_year' => $book['year'] ?? null,
                ];
            }
            foreach ($product['authors'] ?? [] as $order => $name) {
                $rows['product_authors'][] = ['product_id' => $id, 'author_id' => $authors[$name], 'sort_order' => $order];
            }
            foreach ($product['terms'] as $term) {
                $rows['product_terms'][] = ['product_id' => $id, 'term_id' => $terms[$term]];
            }
            foreach ($product['specs'] as $order => [$label, $value]) {
                $rows['product_specs'][] = ['product_id' => $id, 'label' => $label, 'value' => $value, 'sort_order' => $order];
            }
            foreach ($product['bundle'] ?? [] as $order => [$sku, $qty]) {
                $rows['product_bundle_items'][] = ['bundle_id' => $id, 'product_id' => $ids[$sku], 'qty' => $qty, 'sort_order' => $order];
            }
        }
        array_walk($rows, static fn (array $table, string $name) => Db::insertMany($name, $table));
    }
}
