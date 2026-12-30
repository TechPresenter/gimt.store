<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Core\Db;
use Gimt\Support\ProductCards;

/** Brand rows as in api.ts, with the number of visible products. */
final class Brands
{
    private const SELECT = 'SELECT b.id, b.kind, b.name, b.slug, b.logo, b.description,
            (SELECT COUNT(*) FROM products p JOIN categories c ON c.id = p.category_id WHERE p.brand_id = b.id AND ' . ProductCards::VISIBLE . ') AS product_count
        FROM brands b WHERE b.is_active = 1';

    /** @return list<array> featured brands lead */
    public static function list(?string $kind = null, bool $featuredOnly = false, int $limit = 200, int $offset = 0): array
    {
        [$where, $params] = self::filter($kind, $featuredOnly);
        return Db::all(self::SELECT . " $where ORDER BY b.is_featured DESC, b.sort_order, b.name LIMIT ? OFFSET ?", [...$params, $limit, $offset]);
    }

    public static function total(?string $kind = null, bool $featuredOnly = false): int
    {
        [$where, $params] = self::filter($kind, $featuredOnly);
        return Db::value("SELECT COUNT(*) FROM brands b WHERE b.is_active = 1 $where", $params);
    }

    public static function byId(int $id): ?array
    {
        return Db::one(self::SELECT . ' AND b.id = ?', [$id]);
    }

    public static function bySlug(string $slug): ?array
    {
        return Db::one(self::SELECT . ' AND b.slug = ?', [$slug]);
    }

    /** @return array{string, list<string>} */
    private static function filter(?string $kind, bool $featuredOnly): array
    {
        return [($kind === null ? '' : ' AND b.kind = ?') . ($featuredOnly ? ' AND b.is_featured = 1' : ''), $kind === null ? [] : [$kind]];
    }
}
