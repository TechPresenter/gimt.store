<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\Db;
use Gimt\Core\Request;

final class AuthorController extends TaxonomyController
{
    protected const TABLE = 'authors';
    protected const LABEL = 'author';
    protected const IMAGE = 'photo';
    protected const PRODUCTS = "SELECT COUNT(*) FROM product_authors pa JOIN products p ON p.id = pa.product_id WHERE pa.author_id = t.id AND p.status <> 'archived'";
    protected const RULES = [
        'name' => 'required|string|max:120',
        'slug' => 'slug|max:140',
        'bio' => 'text|max:3000',
        'photo' => 'string',
        'is_active' => 'bool|default:1',
    ];

    protected function filtered(Request $request): ListQuery
    {
        return ListQuery::from($request)
            ->search('t.name', 't.slug')
            ->sort(['name' => 't.name, t.id', 'newest' => 't.id DESC', 'products' => 'product_count DESC, t.name, t.id'], 'name');
    }

    protected function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'name' => $row['name'],
            'slug' => $row['slug'],
            'bio' => $row['bio'],
            'photo' => $row['photo'],
            'is_active' => (bool) $row['is_active'],
            'product_count' => $row['product_count'],
        ];
    }

    protected function path(array $row): string
    {
        return "/author/{$row['slug']}";
    }

    protected function ruleKey(array $row): string
    {
        return 'author';
    }

    protected function productIds(int $id): array
    {
        return Db::column('SELECT product_id FROM product_authors WHERE author_id = ?', [$id]);
    }
}
