<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Db;

/** What search results need to know about a product, and which active products lack it. */
final class ProductData
{
    /** counter => [condition on active products p with their book pb, text shown in the list] */
    private const CHECKS = [
        'products_missing_description' => ["COALESCE(p.description, '') = ''", 'No description'],
        'products_missing_image' => ["COALESCE(p.image, '') = ''", 'No image'],
        'products_missing_isbn' => ["p.is_book = 1 AND p.type = 'physical' AND pb.isbn13 IS NULL", 'No ISBN'],
        'products_long_title' => ['CHAR_LENGTH(COALESCE(p.seo_title, p.name)) > 70', 'Title longer than 70 characters'],
    ];
    private const PRODUCTS = "products p LEFT JOIN product_books pb ON pb.product_id = p.id WHERE p.status = 'active'";

    /** @return array<string, int> products by counter */
    public static function counts(): array
    {
        $counts = array_map(static fn (string $name, array $check): string => "COALESCE(SUM($check[0]), 0) AS $name", array_keys(self::CHECKS), self::CHECKS);
        return array_map('intval', Db::one('SELECT ' . implode(', ', $counts) . ' FROM ' . self::PRODUCTS));
    }

    /** Percent of the active products that lack nothing; null without products. */
    public static function complete(): ?float
    {
        $share = Db::value('SELECT 100 * AVG(NOT (' . self::any() . ')) FROM ' . self::PRODUCTS);
        return $share === null ? null : (float) $share;
    }

    /** The 50 best-selling products that lack something. @return list<array{product_id: int, name: string, problems: list<string>}> */
    public static function issues(): array
    {
        $flags = array_map(static fn (string $name, array $check): string => "($check[0]) AS $name", array_keys(self::CHECKS), self::CHECKS);
        $rows = Db::all('SELECT p.id, p.name, ' . implode(', ', $flags) . ' FROM ' . self::PRODUCTS . ' AND (' . self::any() . ') ORDER BY p.sold_count DESC, p.id LIMIT 50');
        return array_map(static fn (array $row): array => [
            'product_id' => $row['id'],
            'name' => $row['name'],
            'problems' => array_column(array_intersect_key(self::CHECKS, array_filter(array_intersect_key($row, self::CHECKS))), 1),
        ], $rows);
    }

    private static function any(): string
    {
        return implode(' OR ', array_map(static fn (array $check): string => "($check[0])", self::CHECKS));
    }
}
