<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\Db;
use Gimt\Core\Request;

/** Brands and publishers. */
final class BrandController extends TaxonomyController
{
    protected const TABLE = 'brands';
    protected const LABEL = 'brand';
    protected const IMAGE = 'logo';
    protected const PRODUCTS = "SELECT COUNT(*) FROM products p WHERE p.brand_id = t.id AND p.status <> 'archived'";
    protected const RULES = [
        'kind' => 'required|in:brand,publisher',
        'name' => 'required|string|max:120',
        'slug' => 'slug|max:140',
        'logo' => 'string',
        'description' => 'text|max:2000',
        'website' => 'url|max:190',
        'is_featured' => 'bool',
        'is_active' => 'bool|default:1',
        'sort_order' => 'int|default:0',
    ];

    protected function filtered(Request $request): ListQuery
    {
        return ListQuery::from($request)
            ->search('t.name', 't.slug')
            ->filter('t.kind', $request->enum('kind', ['brand', 'publisher']))
            ->sort(['name' => 't.name, t.id', 'newest' => 't.id DESC', 'products' => 'product_count DESC, t.name, t.id', 'order' => 't.sort_order, t.name, t.id'], 'name');
    }

    protected function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'kind' => $row['kind'],
            'name' => $row['name'],
            'slug' => $row['slug'],
            'logo' => $row['logo'],
            'description' => $row['description'],
            'website' => $row['website'],
            'is_featured' => (bool) $row['is_featured'],
            'is_active' => (bool) $row['is_active'],
            'sort_order' => $row['sort_order'],
            'product_count' => $row['product_count'],
        ];
    }

    protected function path(array $row): string
    {
        return "/brand/{$row['slug']}";
    }

    protected function ruleKey(array $row): string
    {
        return 'brand';
    }

    protected function productIds(int $id): array
    {
        return Db::column('SELECT id FROM products WHERE brand_id = ?', [$id]);
    }
}
