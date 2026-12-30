<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Core\Db;

/** The CSV layout shared by export and import, so an export can be edited and imported again. */
final class ProductCsv
{
    public const MAX_EXPORT = 50_000;
    public const LIST_SEPARATOR = '|';
    /** column => terms.type */
    public const TERM_COLUMNS = ['classes' => 'class', 'courses' => 'course', 'exams' => 'exam', 'subjects' => 'subject', 'boards' => 'board', 'languages' => 'language'];

    public const COLUMNS = [
        'sku', 'name', 'category', 'mrp', 'price', 'type', 'is_book', 'is_combo', 'brand', 'subtitle', 'short_description', 'description', 'highlights',
        'cost_price', 'gst_rate', 'hsn_code', 'stock_qty', 'low_stock_threshold', 'max_per_order', 'weight_grams', 'image', 'status',
        'is_featured', 'is_bestseller', 'is_trending', 'is_new', 'is_returnable',
        'isbn13', 'isbn10', 'edition', 'language', 'pages', 'binding', 'publication_year', 'authors',
        'classes', 'courses', 'exams', 'subjects', 'boards', 'languages', 'slug', 'seo_title', 'seo_description',
    ];

    /** In the order of COLUMNS. */
    public const SAMPLE = [
        'BOOK-0001', 'Sample Maths Workbook Class 10', 'school-books', 299, 249, 'physical', 'yes', 'no', 'ncert', 'With solved examples', 'One or two sentences for the product page.',
        '<p>Longer description.</p>', 'First point | Second point', 180, 0, '4901', 25, 5, 10, 400, 'products/book-0001.webp', 'draft',
        'no', 'no', 'no', 'yes', 'yes',
        '9780306406157', '', '1st', 'English', 220, 'Paperback', 2026, 'First Author | Second Author',
        'class-10', '', '', 'mathematics', 'cbse', 'english', '', '', '',
    ];

    /**
     * @param list<int> $ids
     * @return iterable<list<mixed>>
     */
    public static function rows(array $ids): iterable
    {
        $categories = Db::pairs('SELECT id, slug FROM categories');
        $brands = Db::pairs('SELECT id, slug FROM brands');
        $authors = Db::pairs('SELECT id, name FROM authors');
        $terms = array_column(Db::all('SELECT id, type, slug FROM terms'), null, 'id');
        $join = static fn (array $values): string => implode(' ' . self::LIST_SEPARATOR . ' ', $values);

        foreach (array_chunk($ids, 200) as $chunk) {
            $products = ProductData::many($chunk);
            foreach ($chunk as $id) {
                $product = $products[$id] ?? null;
                if ($product === null) {
                    continue;
                }
                $values = [
                    'category' => $categories[$product['category_id']],
                    'brand' => $brands[$product['brand_id'] ?? ''] ?? '',
                    'highlights' => $join($product['highlights']),
                    'authors' => $join(array_map(static fn (int $author): string => $authors[$author], $product['author_ids'])),
                ] + ($product['book'] ?? []) + $product;
                foreach (self::TERM_COLUMNS as $column => $type) {
                    $values[$column] = $join(array_column(array_filter(array_intersect_key($terms, array_flip($product['term_ids'])), static fn (array $term): bool => $term['type'] === $type), 'slug'));
                }
                yield array_map(static fn (string $column): mixed => $values[$column] ?? '', self::COLUMNS);
            }
        }
    }
}
