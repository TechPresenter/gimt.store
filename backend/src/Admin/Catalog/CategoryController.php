<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\MediaPath;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Audit;
use Gimt\Support\Design\References;
use Gimt\Support\HtmlSanitizer;
use Gimt\Support\Slug;

/** The category tree: two levels, products only in the lowest one. */
final class CategoryController
{
    private const RULES = [
        'parent_id' => 'int',
        'name' => 'required|string|max:120',
        'short_name' => 'string|max:60',
        'slug' => 'slug|max:140',
        'tagline' => 'string|max:160',
        'description' => 'text|max:5000',
        'icon' => 'string|max:60',
        'image' => 'string',
        'tint' => 'string|max:20',
        'sort_order' => 'int',
        'is_active' => 'bool|default:1',
        'show_in_menu' => 'bool|default:1',
        'seo_title' => 'string|max:190',
        'seo_description' => 'string|max:320',
        'seo_content' => 'text|max:100000',
    ];
    private const UNIQUE = ['uq_categories_slug' => ['slug', 'Another category already uses this address.']];

    public function index(Request $request): Response
    {
        return Response::json(self::tree());
    }

    public function store(Request $request): Response
    {
        $input = self::input($request);
        $input['sort_order'] ??= 1 + (int) Db::value('SELECT MAX(sort_order) FROM categories WHERE parent_id <=> ?', [$input['parent_id']]);
        $id = Write::unique(self::UNIQUE, static fn (): int => Write::run($request, 'category.create', null, "Added category {$input['name']}", static function () use ($input): int {
            $id = Db::insert('categories', $input);
            self::checkStructure();
            return $id;
        }));
        ContentChange::published(self::urls()[$id]);
        return Response::json(self::one($id), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $before = Write::find('categories', $id, 'category');
        $input = self::input($request, $before);
        $input['sort_order'] ??= $before['sort_order'];
        $urls = Write::unique(self::UNIQUE, static fn (): array => Write::run($request, 'category.update', $id, "Updated category {$input['name']}", static fn (): array => self::keepingLinks(
            static function () use ($id, $before, $input): void {
                if ($before['is_active'] && !$input['is_active']) {
                    References::checkUnused('category', $before['slug'], 'category');
                }
                Db::update('categories', $input, ['id' => $id]);
                SlugReferences::rename('category', $before['slug'], $input['slug']);
            },
        )));
        // Search finds products by the names of their category and its parent, and hides those of a hidden category.
        $affectsProducts = $before['name'] !== $input['name'] || $before['parent_id'] !== $input['parent_id'] || (bool) $before['is_active'] !== $input['is_active'];
        $productIds = $affectsProducts ? Db::column('SELECT p.id FROM products p JOIN categories c ON c.id = p.category_id WHERE ? IN (c.id, c.parent_id)', [$id]) : [];
        ContentChange::products($productIds, self::urls()[$id], ...$urls);
        return Response::json(self::one($id));
    }

    public function destroy(Request $request, int $id): Response
    {
        $category = Write::find('categories', $id, 'category');
        $url = self::urls()[$id];
        Write::run($request, 'category.delete', $id, "Deleted category {$category['name']}", static function () use ($id, $category): void {
            $count = static fn (string $table, string $column): int => Db::value("SELECT COUNT(*) FROM $table WHERE $column = ?", [$id]);
            [$children, $products, $coupons] = [$count('categories', 'parent_id'), $count('products', 'category_id'), $count('coupons', 'category_id')];
            $problem = match (true) {
                $children > 0 => "This category has $children " . ($children === 1 ? 'subcategory' : 'subcategories') . '. Move or delete them first.',
                $products > 0 => "This category has $products " . ($products === 1 ? 'product' : 'products') . ', archived ones included. Move them to another category first, or hide this category.',
                // The database would drop the limit and make the coupon valid for the whole store.
                $coupons > 0 => 'A coupon is limited to this category. Change or delete the coupon first.',
                default => null,
            };
            if ($problem !== null) {
                throw ApiException::conflict($problem);
            }
            References::checkUnused('category', $category['slug'], 'category');
            Db::delete('categories', ['id' => $id]);
        });
        ContentChange::published($url);
        return Response::json(['ok' => true]);
    }

    public function reorder(Request $request): Response
    {
        $items = $request->validate([
            'items' => 'required|array|max:500', 'items.*.id' => 'required|int', 'items.*.sort_order' => 'required|int', 'items.*.parent_id' => 'int',
        ])['items'];
        [$urls, $moved] = Db::tx(static function () use ($request, $items): array {
            $parents = Db::pairs('SELECT id, parent_id FROM categories');
            $moved = array_keys(array_filter(array_column($items, 'parent_id', 'id'), static fn (?int $parent, int $id): bool => $parent !== ($parents[$id] ?? null), ARRAY_FILTER_USE_BOTH));
            $urls = self::keepingLinks(static function () use ($items): void {
                foreach ($items as $item) {
                    if ($item['parent_id'] !== null) {
                        Write::find('categories', $item['parent_id'], 'category');
                    }
                    Db::update('categories', ['sort_order' => $item['sort_order'], 'parent_id' => $item['parent_id']], ['id' => $item['id']]);
                }
            });
            Audit::log($request, 'category.reorder', 'category', null, 'Changed the order of ' . count($items) . ' categories');
            return [$urls, $moved];
        });
        ContentChange::products(Db::column('SELECT id FROM products WHERE category_id IN (' . Db::in($moved) . ')', $moved), ...$urls);
        return Response::json(self::tree());
    }

    /**
     * Runs a change to the tree, checks the result and leaves redirects for every address that moved,
     * subcategories included. Returns the old and new addresses.
     *
     * @return list<string>
     */
    private static function keepingLinks(callable $change): array
    {
        $before = self::urls();
        $change();
        self::checkStructure();
        $moved = [];
        foreach (array_diff_assoc(self::urls(), $before) as $id => $url) {
            ContentChange::moved($before[$id], $url);
            array_push($moved, $before[$id], $url);
        }
        return $moved;
    }

    private static function checkStructure(): void
    {
        $tooDeep = Db::value('SELECT c.name FROM categories c JOIN categories p ON p.id = c.parent_id WHERE p.parent_id IS NOT NULL LIMIT 1');
        if ($tooDeep !== null) {
            throw ApiException::validation(['parent_id' => "\"$tooDeep\" would end up on a third level. Only top-level categories can have subcategories."]);
        }
        $mixed = Db::value('SELECT c.name FROM categories c WHERE EXISTS (SELECT 1 FROM categories child WHERE child.parent_id = c.id) AND EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id) LIMIT 1');
        if ($mixed !== null) {
            throw ApiException::validation(['parent_id' => "\"$mixed\" has products of its own, so it cannot have subcategories. Move its products first."]);
        }
    }

    /** @return array<int, string> storefront address of every category, hidden ones included */
    private static function urls(): array
    {
        return Db::pairs("SELECT c.id, CONCAT_WS('/', '/category', p.slug, c.slug) FROM categories c LEFT JOIN categories p ON p.id = c.parent_id");
    }

    private static function input(Request $request, ?array $before = null): array
    {
        $input = $request->fill($before ?? [])->validate(self::RULES);
        MediaPath::check(['image' => $input['image']]);
        if ($input['parent_id'] !== null && Db::value('SELECT 1 FROM categories WHERE id = ?', [$input['parent_id']]) === null) {
            throw ApiException::validation(['parent_id' => 'This category no longer exists.']);
        }
        $input['seo_content'] = HtmlSanitizer::clean($input['seo_content']);
        MediaPath::checkHtml(['seo_content' => $input['seo_content']]);
        $input['slug'] ??= Slug::unique('categories', $input['name'], $before['id'] ?? null);
        return $input;
    }

    private static function one(int $id): array
    {
        foreach (self::tree() as $top) {
            foreach ([$top, ...$top['children']] as $node) {
                if ($node['id'] === $id) {
                    return $node;
                }
            }
        }
        throw ApiException::notFound('This category no longer exists.');
    }

    /** @return list<array> AdminCategory[], hidden ones included */
    private static function tree(): array
    {
        $urls = self::urls();
        $counts = Db::pairs("SELECT category_id, COUNT(*) FROM products WHERE status <> 'archived' GROUP BY category_id");
        $byParent = [];
        foreach (Db::all('SELECT * FROM categories ORDER BY sort_order, name, id') as $row) {
            $byParent[$row['parent_id'] ?? 0][] = $row;
        }
        $nodes = static function (int $parentId) use (&$nodes, $byParent, $urls, $counts): array {
            return array_map(static function (array $row) use ($nodes, $urls, $counts): array {
                $children = $nodes($row['id']);
                return [
                    'id' => $row['id'],
                    'parent_id' => $row['parent_id'],
                    'name' => $row['name'],
                    'short_name' => $row['short_name'],
                    'slug' => $row['slug'],
                    'url' => $urls[$row['id']],
                    'tagline' => $row['tagline'],
                    'description' => $row['description'],
                    'icon' => $row['icon'],
                    'image' => $row['image'],
                    'tint' => $row['tint'],
                    'product_count' => ($counts[$row['id']] ?? 0) + array_sum(array_column($children, 'product_count')),
                    'sort_order' => $row['sort_order'],
                    'is_active' => (bool) $row['is_active'],
                    'show_in_menu' => (bool) $row['show_in_menu'],
                    'seo_title' => $row['seo_title'],
                    'seo_description' => $row['seo_description'],
                    'seo_content' => $row['seo_content'],
                    'children' => $children,
                ];
            }, $byParent[$parentId] ?? []);
        };
        return $nodes(0);
    }
}
