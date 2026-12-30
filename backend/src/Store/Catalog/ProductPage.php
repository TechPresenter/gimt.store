<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Core\Db;
use Gimt\Store\Reviews\Ratings;
use Gimt\Store\Seo\Redirects;
use Gimt\Support\CategoryTree;
use Gimt\Support\Features;
use Gimt\Support\Format;
use Gimt\Support\Isbn;
use Gimt\Support\ProductCards;

/** Everything about one visible product. */
final class ProductPage
{
    private const FORMATS = ['application/pdf' => 'PDF', 'application/epub+zip' => 'EPUB', 'application/zip' => 'ZIP'];

    /** Row of a visible product; 404 with redirect_to when the address has moved. */
    public static function find(string $slug): array
    {
        return Db::one('SELECT p.* FROM products p JOIN categories c ON c.id = p.category_id WHERE p.slug = ? AND ' . ProductCards::VISIBLE, [$slug])
            ?? throw Redirects::missing("/product/$slug", 'This product is no longer available.');
    }

    /** ProductDetail in api.ts */
    public static function detail(string $slug): array
    {
        $row = self::find($slug);
        $id = $row['id'];
        $book = $row['is_book'] ? Db::one('SELECT isbn13, isbn10, edition, language, pages, binding, publication_year FROM product_books WHERE product_id = ?', [$id]) : null;
        return ProductCards::byIds([$id])[0] + [
            'sku' => $row['sku'],
            'short_description' => $row['short_description'],
            'description' => $row['description'],
            'highlights' => array_values(array_map('strval', Format::json($row['highlights']))),
            'images' => self::images($row),
            'specs' => Db::all('SELECT label, value FROM product_specs WHERE product_id = ? ORDER BY sort_order, id', [$id]),
            'book' => $book === null ? null : ['isbn13' => Isbn::shown($book['isbn13']), 'isbn10' => Isbn::shown($book['isbn10'])] + $book,
            'author_list' => Db::all('SELECT a.name, a.slug FROM product_authors pa JOIN authors a ON a.id = pa.author_id WHERE pa.product_id = ? AND a.is_active = 1 ORDER BY pa.sort_order, a.name', [$id]),
            'brand_detail' => $row['brand_id'] === null ? null : Brands::byId($row['brand_id']),
            'terms' => array_values(array_filter(
                Db::all('SELECT t.type, t.name, t.slug FROM product_terms pt JOIN terms t ON t.id = pt.term_id WHERE pt.product_id = ? AND t.is_active = 1 ORDER BY t.type, t.sort_order, t.name', [$id]),
                static fn (array $term): bool => Terms::isOn($term['type']),
            )),
            'breadcrumbs' => CategoryTree::breadcrumbs($row['category_id']),
            'bundle_items' => $row['is_combo'] ? self::bundle($id) : [],
            'digital' => $row['type'] === 'digital' ? self::digital($id) : null,
            'is_returnable' => $row['type'] === 'physical' && $row['is_returnable'],
            'weight_grams' => $row['weight_grams'],
            'gst_rate' => (float) $row['gst_rate'],
            'structured_rating' => Features::on('reviews') ? Ratings::structured($id) : null,
            'seo_title' => $row['seo_title'],
            'seo_description' => $row['seo_description'],
            'updated_at' => Format::iso($row['updated_at']),
        ];
    }

    /**
     * Same exam, subject, class or course first, then the same category and brand.
     *
     * @return list<array> ProductCard[]
     */
    public static function related(string $slug, int $limit = 12): array
    {
        $row = self::find($slug);
        $terms = Db::column("SELECT pt.term_id FROM product_terms pt JOIN terms t ON t.id = pt.term_id WHERE pt.product_id = ? AND t.type IN ('exam', 'subject', 'class', 'course')", [$row['id']]);
        return ProductCards::byIds(Db::column(
            'SELECT p.id FROM products p JOIN categories c ON c.id = p.category_id
             LEFT JOIN (SELECT product_id, COUNT(*) AS n FROM product_terms WHERE term_id IN (' . Db::in($terms) . ') GROUP BY product_id) shared ON shared.product_id = p.id
             WHERE ' . ProductCards::VISIBLE . ' AND p.id <> ? AND (shared.n > 0 OR p.category_id = ?)
             ORDER BY 2 * COALESCE(shared.n, 0) + 3 * (p.category_id = ?) + (p.brand_id <=> ?) DESC, p.sold_count DESC, p.id LIMIT ?',
            [...$terms, $row['id'], $row['category_id'], $row['category_id'], $row['brand_id'], $limit],
        ));
    }

    /**
     * What customers ordered together with this product, topped up from its category.
     *
     * @return list<array> ProductCard[]
     */
    public static function boughtTogether(string $slug, int $limit = 3): array
    {
        $row = self::find($slug);
        $from = 'FROM products p JOIN categories c ON c.id = p.category_id';
        $buyable = ProductCards::VISIBLE . " AND (p.type = 'digital' OR p.stock_qty > 0) AND p.id <> ?";
        $ids = Db::column(
            "SELECT p.id $from JOIN (
                SELECT other.product_id, COUNT(DISTINCT other.order_id) AS n FROM order_items mine JOIN order_items other ON other.order_id = mine.order_id AND other.product_id <> mine.product_id
                JOIN orders o ON o.id = mine.order_id WHERE mine.product_id = ? AND o.status NOT IN ('pending_payment', 'cancelled') GROUP BY other.product_id
             ) pairs ON pairs.product_id = p.id WHERE $buyable ORDER BY pairs.n DESC, p.sold_count DESC, p.id LIMIT ?",
            [$row['id'], $row['id'], $limit],
        );
        if (count($ids) < $limit) {
            $ids = [...$ids, ...Db::column("SELECT p.id $from WHERE $buyable AND p.category_id = ? ORDER BY p.sold_count DESC, p.id LIMIT ?", [$row['id'], $row['category_id'], 2 * $limit])];
        }
        return ProductCards::byIds(array_slice(array_values(array_unique($ids)), 0, $limit));
    }

    /** @return list<array{path: string, alt: string|null}> the main image always comes first */
    private static function images(array $row): array
    {
        $images = Db::all('SELECT path, alt FROM product_images WHERE product_id = ? ORDER BY sort_order, id', [$row['id']]);
        $main = array_search($row['image'], array_column($images, 'path'), true);
        if ($row['image'] === null) {
            return $images;
        }
        $first = $main === false ? ['path' => $row['image'], 'alt' => $row['name']] : $images[$main];
        unset($images[$main === false ? -1 : $main]);
        return [$first, ...array_values($images)];
    }

    /** @return list<array> ProductCard & {qty} */
    private static function bundle(int $id): array
    {
        $quantities = Db::pairs('SELECT product_id, qty FROM product_bundle_items WHERE bundle_id = ? ORDER BY sort_order, product_id', [$id]);
        return array_map(static fn (array $card): array => $card + ['qty' => $quantities[$card['id']]], ProductCards::byIds(array_keys($quantities)));
    }

    /** @return array{file_count: int, total_bytes: int, formats: list<string>, has_sample: bool} */
    private static function digital(int $id): array
    {
        $files = Db::all('SELECT mime, original_name, size_bytes, is_sample FROM digital_files WHERE product_id = ? AND is_active = 1 ORDER BY sort_order, id', [$id]);
        $paid = array_filter($files, static fn (array $f): bool => !$f['is_sample']);
        $format = static fn (array $f): string => self::FORMATS[$f['mime']] ?? strtoupper(pathinfo($f['original_name'], PATHINFO_EXTENSION));
        return [
            'file_count' => count($paid),
            'total_bytes' => (int) array_sum(array_column($paid, 'size_bytes')),
            'formats' => array_values(array_unique(array_filter(array_map($format, $paid)))),
            'has_sample' => count($paid) < count($files) && Features::on('samples'),
        ];
    }
}
