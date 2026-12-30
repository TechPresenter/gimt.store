<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ListQuery;

/** ?category= of admin lists: an id or slug; a parent includes its subcategories, hidden ones too. */
final class CategoryFilter
{
    /** Needs "categories c" and "categories parent" in the FROM. */
    public const JOINS = 'JOIN categories c ON c.id = p.category_id LEFT JOIN categories parent ON parent.id = c.parent_id';

    public static function apply(ListQuery $list, ?string $category): ListQuery
    {
        return match (true) {
            $category === null => $list,
            ctype_digit($category) => $list->where('c.id = ? OR parent.id = ?', [(int) $category, (int) $category]),
            default => $list->where('c.slug = ? OR parent.slug = ?', [$category, $category]),
        };
    }
}
