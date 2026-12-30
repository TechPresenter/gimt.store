<?php
declare(strict_types=1);

namespace Gimt\Support;

use Gimt\Core\Db;
use Gimt\Core\FileCache;

/**
 * Active categories with product counts, cached for 5 minutes. Counts cover visible products of the
 * category and everything below it. Call flush() after changing categories or products.
 */
final class CategoryTree
{
    /** @var array<int, array>|null */
    private static ?array $rows = null;

    /** CategoryNode[] for the whole tree, or only what belongs in the menu. */
    public static function tree(bool $menuOnly = false): array
    {
        return self::children(null, $menuOnly);
    }

    /** One CategoryNode with its children, or null. */
    public static function node(string|int $slugOrId): ?array
    {
        $row = self::find($slugOrId);
        return $row === null ? null : self::toNode($row, false);
    }

    /** Flat row: id, parent_id, name, short_name, slug, url, tagline, icon, image, tint, product_count, show_in_menu. */
    public static function find(string|int $slugOrId): ?array
    {
        $rows = self::rows();
        if (is_int($slugOrId)) {
            return $rows[$slugOrId] ?? null;
        }
        $id = array_search($slugOrId, array_column($rows, 'slug', 'id'), true);
        return $id === false ? null : $rows[$id];
    }

    /** The category's own id and every id below it; [] when unknown. @return list<int> */
    public static function descendantIds(string|int $slugOrId): array
    {
        $row = self::find($slugOrId);
        if ($row === null) {
            return [];
        }
        $ids = [$row['id']];
        foreach (self::rows() as $child) {
            if ($child['parent_id'] === $row['id']) {
                array_push($ids, ...self::descendantIds($child['id']));
            }
        }
        return $ids;
    }

    /** "/category/books-textbooks/school-books"; "/categories" for a hidden or unknown category. */
    public static function url(string|int $slugOrId): string
    {
        return self::find($slugOrId)['url'] ?? '/categories';
    }

    /** From the top category down to this one. @return list<array{name: string, url: string}> */
    public static function breadcrumbs(string|int $slugOrId): array
    {
        $trail = [];
        for ($row = self::find($slugOrId); $row !== null; $row = $row['parent_id'] === null ? null : self::find($row['parent_id'])) {
            array_unshift($trail, ['name' => $row['name'], 'url' => $row['url']]);
        }
        return $trail;
    }

    /** Also drops every other "catalog:" cache entry. */
    public static function flush(): void
    {
        Db::afterCommit(static function (): void {
            self::$rows = null;
            FileCache::flush('catalog');
        });
    }

    /** @return array<int, array> by id, parents before children, hidden branches left out */
    private static function rows(): array
    {
        return self::$rows ??= FileCache::remember('catalog:categories', 300, static function (): array {
            $hasDigital = Features::on('ebooks');
            $counts = Db::pairs("SELECT category_id, COUNT(*) FROM products WHERE status = 'active'" . ($hasDigital ? '' : " AND type = 'physical'") . ' GROUP BY category_id');
            $digitalOnly = $hasDigital ? [] : self::digitalOnly();
            $byParent = [];
            foreach (Db::all(
                'SELECT id, parent_id, name, short_name, slug, tagline, icon, image, tint, show_in_menu
                 FROM categories WHERE is_active = 1 ORDER BY sort_order, name',
            ) as $row) {
                $byParent[$row['parent_id'] ?? 0][] = $row;
            }
            $rows = [];
            $walk = static function (int $parentId, string $url) use (&$walk, &$rows, $byParent, $counts, $digitalOnly): int {
                $total = 0;
                foreach ($byParent[$parentId] ?? [] as $row) {
                    if (isset($digitalOnly[$row['id']])) {
                        continue;
                    }
                    $row['url'] = "$url/{$row['slug']}";
                    $row['show_in_menu'] = (bool) $row['show_in_menu'];
                    $rows[$row['id']] = $row;
                    $count = ($counts[$row['id']] ?? 0) + $walk($row['id'], $row['url']);
                    $rows[$row['id']]['product_count'] = $count;
                    $total += $count;
                }
                return $total;
            };
            $walk(0, '/category');
            return $rows;
        });
    }

    /** Categories that hold nothing but digital products, themselves and below them. @return array<int, true> */
    private static function digitalOnly(): array
    {
        return array_fill_keys(Db::column(
            "SELECT c.id FROM categories c JOIN categories own ON own.id = c.id OR own.parent_id = c.id JOIN products p ON p.category_id = own.id AND p.status = 'active'
             GROUP BY c.id HAVING SUM(p.type = 'physical') = 0",
        ), true);
    }

    /** Addresses of the categories that visitors do not get to see at the moment. @return list<string> */
    public static function hiddenUrls(): array
    {
        return FileCache::remember('catalog:hidden-categories', 300, static function (): array {
            $ids = Features::on('ebooks') ? [] : array_keys(self::digitalOnly());
            return Db::column(
                "SELECT CONCAT_WS('/', '/category', p.slug, c.slug) FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
                 WHERE c.is_active = 0 OR c.id IN (" . implode(',', $ids ?: [0]) . ') ORDER BY c.id',
            );
        });
    }

    private static function children(?int $parentId, bool $menuOnly): array
    {
        $nodes = [];
        foreach (self::rows() as $row) {
            if ($row['parent_id'] === $parentId && (!$menuOnly || $row['show_in_menu'])) {
                $nodes[] = self::toNode($row, $menuOnly);
            }
        }
        return $nodes;
    }

    private static function toNode(array $row, bool $menuOnly): array
    {
        return [
            'id' => $row['id'],
            'parent_id' => $row['parent_id'],
            'name' => $row['name'],
            'short_name' => $row['short_name'],
            'slug' => $row['slug'],
            'url' => $row['url'],
            'tagline' => $row['tagline'],
            'icon' => $row['icon'],
            'image' => $row['image'],
            'tint' => $row['tint'],
            'product_count' => $row['product_count'],
            'children' => self::children($row['id'], $menuOnly),
        ];
    }
}
