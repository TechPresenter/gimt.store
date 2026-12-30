<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Support\ProductCards;

/** Listing pages, home rails and collections all read products through here. */
final class ProductList
{
    /** @return list<array> ProductCard[] */
    public static function cards(ProductFilter $filter, int $limit, int $offset = 0, ?string $sort = null): array
    {
        [$where, $params] = $filter->where();
        [$order, $orderParams] = $filter->order($filter->sort($sort));
        return ProductCards::find($where, [...$params, ...$orderParams], $order, $limit, $offset);
    }

    public static function total(ProductFilter $filter): int
    {
        return ProductCards::count(...$filter->where());
    }

    /**
     * Cards for a set of rules such as ['collection' => 'best-sellers'] or ['category' => 'stationery', 'sort' => 'newest'].
     *
     * @return list<array> ProductCard[]
     */
    public static function forRules(array $rules, int $limit): array
    {
        return self::cards(new ProductFilter($rules), $limit);
    }
}
