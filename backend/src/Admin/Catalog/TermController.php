<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\Db;
use Gimt\Core\Request;

/** Classes, courses, exams, subjects, boards and languages. */
final class TermController extends TaxonomyController
{
    protected const TABLE = 'terms';
    protected const LABEL = 'term';
    protected const PRODUCTS = "SELECT COUNT(*) FROM product_terms pt JOIN products p ON p.id = pt.product_id WHERE pt.term_id = t.id AND p.status <> 'archived'";
    protected const RULES = [
        'type' => 'required|in:class,course,exam,subject,board,language',
        'name' => 'required|string|max:100',
        'slug' => 'slug|max:120',
        'tagline' => 'string|max:160',
        'description' => 'text|max:5000',
        'icon' => 'string|max:60',
        'tint' => 'string|max:20',
        'is_popular' => 'bool',
        'is_active' => 'bool|default:1',
        'sort_order' => 'int|default:0',
        'seo_title' => 'string|max:190',
        'seo_description' => 'string|max:320',
    ];
    /** Only these have a page in the store. */
    private const PAGES = ['class', 'course', 'exam'];

    protected function filtered(Request $request): ListQuery
    {
        return ListQuery::from($request)
            ->search('t.name', 't.slug')
            ->filter('t.type', $request->enum('type', ['class', 'course', 'exam', 'subject', 'board', 'language']))
            ->sort(['order' => 't.type, t.sort_order, t.name, t.id', 'name' => 't.name, t.id', 'products' => 'product_count DESC, t.name, t.id'], 'order');
    }

    protected function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'type' => $row['type'],
            'name' => $row['name'],
            'slug' => $row['slug'],
            'tagline' => $row['tagline'],
            'description' => $row['description'],
            'icon' => $row['icon'],
            'tint' => $row['tint'],
            'is_popular' => (bool) $row['is_popular'],
            'is_active' => (bool) $row['is_active'],
            'sort_order' => $row['sort_order'],
            'product_count' => $row['product_count'],
            'seo_title' => $row['seo_title'],
            'seo_description' => $row['seo_description'],
        ];
    }

    protected function path(array $row): ?string
    {
        return in_array($row['type'], self::PAGES, true) ? "/{$row['type']}/{$row['slug']}" : null;
    }

    protected function ruleKey(array $row): string
    {
        return $row['type'];
    }

    protected function slugScope(array $input): array
    {
        return ['type' => $input['type']];
    }

    protected function productIds(int $id): array
    {
        return Db::column('SELECT product_id FROM product_terms WHERE term_id = ?', [$id]);
    }
}
