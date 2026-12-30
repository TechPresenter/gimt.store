<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\Features;

final class Collections
{
    /** @return list<array> Collection[] */
    public static function list(): array
    {
        return !Features::on('collections') ? [] : FileCache::remember('catalog:collections', 300, static fn (): array => array_map(
            static fn (array $row): array => $row + ['product_count' => ProductList::total(new ProductFilter(['collection' => $row['slug']]))],
            Db::all('SELECT id, name, slug, tagline, description, image, icon, tint, seo_title, seo_description FROM collections WHERE is_active = 1 ORDER BY sort_order, name'),
        ));
    }

    public static function find(string $slug): ?array
    {
        return array_column(self::list(), null, 'slug')[$slug] ?? null;
    }
}
