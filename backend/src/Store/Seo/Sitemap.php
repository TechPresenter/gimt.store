<?php
declare(strict_types=1);

namespace Gimt\Store\Seo;

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Seo\Records;
use Gimt\Store\Catalog\Collections;
use Gimt\Store\Content\Design;
use Gimt\Support\CategoryTree;
use Gimt\Support\Features;
use Gimt\Support\Format;
use Gimt\Support\ProductCards;

/** Every page search engines should know: active, not empty and not marked noindex. */
final class Sitemap
{
    /** Content pages that have a storefront route. */
    public const PAGE_PATHS = [
        'about' => '/about', 'terms' => '/policies/terms', 'privacy' => '/policies/privacy', 'shipping-policy' => '/policies/shipping',
        'returns-policy' => '/policies/returns', 'partnership' => '/partnership',
    ];

    private const VISIBLE_PRODUCTS = 'products p JOIN categories c ON c.id = p.category_id AND ' . ProductCards::VISIBLE;

    /** @return array<string, list<array{path: string, updated_at: string|null, image: string|null, name: string}>> */
    public static function data(): array
    {
        return FileCache::remember('catalog:sitemap', 600, self::load(...));
    }

    private static function load(): array
    {
        $groups = [
            'static' => array_map(static fn (string $path, string $name): array => ['path' => $path, 'updated_at' => null, 'image' => null, 'name' => $name], array_keys(Records::ROUTES), Records::ROUTES),
            'products' => Db::all("SELECT CONCAT('/product/', p.slug) AS path, p.updated_at, p.image, p.name FROM " . self::VISIBLE_PRODUCTS . ' ORDER BY p.id LIMIT 50000'),
            'categories' => self::categories(),
            'terms' => Db::all(
                "SELECT CONCAT('/', t.type, '/', t.slug) AS path, MAX(p.updated_at) AS updated_at, NULL AS image, t.name FROM terms t
                 JOIN product_terms pt ON pt.term_id = t.id JOIN " . self::VISIBLE_PRODUCTS . " ON p.id = pt.product_id
                 WHERE t.is_active = 1 AND t.type IN ('class', 'course', 'exam') GROUP BY t.id ORDER BY t.type, t.sort_order, t.name",
            ),
            'brands' => Db::all(
                "SELECT CONCAT('/brand/', b.slug) AS path, GREATEST(b.updated_at, MAX(p.updated_at)) AS updated_at, b.logo AS image, b.name FROM brands b
                 JOIN " . self::VISIBLE_PRODUCTS . ' ON p.brand_id = b.id WHERE b.is_active = 1 GROUP BY b.id ORDER BY b.name',
            ),
            'authors' => Db::all(
                "SELECT CONCAT('/author/', a.slug) AS path, GREATEST(a.updated_at, MAX(p.updated_at)) AS updated_at, a.photo AS image, a.name FROM authors a
                 JOIN product_authors pa ON pa.author_id = a.id JOIN " . self::VISIBLE_PRODUCTS . ' ON p.id = pa.product_id WHERE a.is_active = 1 GROUP BY a.id ORDER BY a.name LIMIT 50000',
            ),
            'collections' => self::collections(),
            'posts' => Db::all("SELECT CONCAT('/blog/', slug) AS path, updated_at, cover AS image, title AS name FROM blog_posts WHERE status = 'published' AND published_at <= NOW() ORDER BY published_at DESC LIMIT 50000"),
            'pages' => self::pages(),
        ];
        $hidden = array_flip(Records::hiddenPaths());
        return array_map(static fn (array $rows): array => array_values(array_map(
            static fn (array $row): array => ['path' => $row['path'], 'updated_at' => Format::iso($row['updated_at']), 'image' => $row['image'], 'name' => $row['name']],
            array_filter($rows, static fn (array $row): bool => !isset($hidden[$row['path']]) && Features::pathIsOn($row['path'])),
        )), $groups);
    }

    private static function categories(): array
    {
        $updated = Db::pairs('SELECT id, updated_at FROM categories');
        $rows = [];
        $walk = static function (array $nodes) use (&$walk, &$rows, $updated): void {
            foreach (array_filter($nodes, static fn (array $n): bool => $n['product_count'] > 0) as $node) {
                $rows[] = ['path' => $node['url'], 'updated_at' => $updated[$node['id']] ?? null, 'image' => $node['image'], 'name' => $node['name']];
                $walk($node['children']);
            }
        };
        $walk(CategoryTree::tree());
        return $rows;
    }

    private static function collections(): array
    {
        $updated = Db::pairs('SELECT id, updated_at FROM collections');
        return array_map(
            static fn (array $c): array => ['path' => "/collection/{$c['slug']}", 'updated_at' => $updated[$c['id']] ?? null, 'image' => $c['image'], 'name' => $c['name']],
            array_filter(Collections::list(), static fn (array $c): bool => $c['product_count'] > 0),
        );
    }

    /** Content pages and the landing pages of the visual editor. */
    private static function pages(): array
    {
        $rows = array_filter(Db::all('SELECT slug, updated_at, title FROM pages WHERE is_active = 1 ORDER BY id'), static fn (array $row): bool => isset(self::PAGE_PATHS[$row['slug']]));
        $published = Db::value("SELECT published_at FROM design_versions WHERE status = 'published'");
        return [
            ...array_map(static fn (array $row): array => ['path' => self::PAGE_PATHS[$row['slug']], 'updated_at' => $row['updated_at'], 'image' => null, 'name' => $row['title']], $rows),
            ...array_map(static fn (array $page): array => ['path' => "/p/{$page['slug']}", 'updated_at' => $published, 'image' => $page['og_image'], 'name' => $page['title']], Design::publicPages()),
        ];
    }
}
