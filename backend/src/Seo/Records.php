<?php
declare(strict_types=1);

namespace Gimt\Seo;

use Gimt\Core\Db;
use Gimt\Store\Catalog\Collections;
use Gimt\Store\Content\Design;
use Gimt\Store\Seo\Sitemap;
use Gimt\Support\CategoryTree;
use Gimt\Support\Isbn;
use Gimt\Support\Money;
use Gimt\Support\Pricing;
use Gimt\Support\ProductCards;

/**
 * Every page of the shop that can have a title and description, whichever table it comes from.
 * A row has the columns of columns(). "own" is what somebody typed for this page; an override of a record wins over it.
 */
final class Records
{
    /** type => [name in the singular, table that keeps seo_title and seo_description] */
    public const TYPES = [
        'product' => ['Product', 'products'],
        'category' => ['Category', 'categories'],
        'collection' => ['Collection', 'collections'],
        'exam' => ['Exam', 'terms'],
        'class' => ['Class', 'terms'],
        'course' => ['Course', 'terms'],
        'brand' => ['Brand', 'brands'],
        'publisher' => ['Publisher', 'brands'],
        'author' => ['Author', 'authors'],
        'page' => ['Page', 'pages'],
        'post' => ['Blog post', 'blog_posts'],
        'route' => ['Shop page', null], // title and description are kept in seo_overrides
    ];

    private const ALIASES = [
        'product' => 'p', 'category' => 'c', 'collection' => 'cl', 'exam' => 't', 'class' => 't', 'course' => 't', 'brand' => 'b', 'publisher' => 'b',
        'author' => 'a', 'post' => 'bp', 'page' => 'pg',
    ];

    /** Pages the store has without a record behind them. */
    public const ROUTES = [
        '/' => 'Homepage', '/shop' => 'All products', '/categories' => 'All categories', '/ebooks' => 'E-books', '/exams' => 'Exams',
        '/collections' => 'Collections', '/brands' => 'Brands and publishers', '/offers' => 'Offers', '/blog' => 'Blog', '/help' => 'Help center',
        '/contact' => 'Contact', '/bulk-order' => 'Bulk order', '/become-a-vendor' => 'Become a vendor',
    ];

    /**
     * SQL for "FROM (…) r" with the seo_meta and seo_overrides columns joined; see columns().
     *
     * @param list<string> $types
     * @param string|null $slug only the record with this slug
     * @return array{string, list<string>} SQL and its parameters
     */
    public static function from(array $types, ?string $slug = null): array
    {
        $selects = [];
        $params = [];
        foreach ($types as $type) {
            [$sql, $values] = $type === 'route' ? self::routes() : [self::select($type) . ($slug === null ? '' : ' AND ' . self::ALIASES[$type] . '.slug = ?'), $slug === null ? [] : [$slug]];
            $selects[] = $sql;
            array_push($params, ...$values);
        }
        $sql = '(' . implode(' UNION ALL ', $selects) . ') r
            LEFT JOIN seo_meta m ON m.type = r.type AND m.record_key = r.record_key
            LEFT JOIN seo_overrides o ON o.path = r.path';
        return [$sql, $params];
    }

    public static function columns(): string
    {
        return 'r.type, r.record_key, r.name, r.path, r.image, m.focus_keyword,
            IF(r.type = \'route\', r.seo_title, NULL) AS page_title, IF(r.type = \'route\', r.seo_description, NULL) AS page_description,
            IF(r.type = \'route\', o.title, r.seo_title) AS seo_title, IF(r.type = \'route\', o.description, r.seo_description) AS seo_description,
            IF(r.type = \'route\', o.og_image, m.og_image) AS share_image, IF(r.type = \'route\', COALESCE(o.noindex, 0), COALESCE(m.noindex, 0)) AS noindex,
            IF(r.type = \'route\', NULL, o.id) AS override_id, o.title AS override_title, o.description AS override_description, o.og_image AS override_image, o.noindex AS override_noindex';
    }

    /** The row of a store address, or null when no record has it. */
    public static function byPath(string $path): ?array
    {
        $type = match (true) {
            isset(self::ROUTES[$path]) => 'route',
            in_array($path, Sitemap::PAGE_PATHS, true) => 'page',
            preg_match('#^/(product|collection|exam|class|course|brand|author|blog|category|p)/#', $path, $m) === 1 => $m[1],
            default => null,
        };
        $types = ['blog' => ['post'], 'p' => ['route'], 'brand' => ['brand', 'publisher']][$type ?? ''] ?? [$type];
        if ($type === null) {
            return null;
        }
        [$sql, $params] = self::from($types, in_array($type, ['page', 'route', 'p'], true) ? null : basename($path));
        return Db::one('SELECT ' . self::columns() . " FROM $sql WHERE r.path = ?", [...$params, $path]);
    }

    /** @return list<string> pages that ask search engines to stay away */
    public static function hiddenPaths(): array
    {
        $types = array_intersect(array_keys(self::TYPES), Db::column('SELECT DISTINCT type FROM seo_meta WHERE noindex = 1'));
        [$sql, $params] = $types === [] ? [null, []] : self::from(array_values($types));
        return [
            ...Db::column('SELECT path FROM seo_overrides WHERE noindex = 1'),
            ...($sql === null ? [] : Db::column("SELECT r.path FROM $sql WHERE m.noindex = 1", $params)),
        ];
    }

    /**
     * The values of the pattern variables, for rows of any mix of types.
     *
     * @param list<array> $rows
     * @param list<string> $used only these are looked up
     * @return list<array<string, string>> in the order of $rows
     */
    public static function values(array $rows, array $used, string $store): array
    {
        $byTable = [];
        foreach ($rows as $row) {
            if ($row['type'] !== 'route') {
                $byTable[self::TYPES[$row['type']][1]][(int) $row['record_key']] = true;
            }
        }
        $found = [];
        foreach ($byTable as $table => $ids) {
            $found[$table] = self::details($table, array_keys($ids), $used);
        }
        return array_map(static fn (array $row): array => array_map('strval', array_filter(
            ($found[self::TYPES[$row['type']][1] ?? ''][(int) $row['record_key']] ?? []) + ['name' => $row['name'], 'store' => $store],
            static fn (mixed $value): bool => $value !== null,
        )), $rows);
    }

    /** The HTML a page shows about its record, for the checks of the meta editor. */
    public static function text(string $type, string $key): string
    {
        $columns = [
            'products' => "short_description, ' ', description", 'categories' => "description, ' ', seo_content", 'collections' => 'description', 'terms' => 'description',
            'brands' => 'description', 'authors' => 'bio', 'pages' => 'body', 'blog_posts' => "excerpt, ' ', body",
        ];
        $table = self::TYPES[$type][1];
        return $table === null ? '' : (string) Db::value("SELECT CONCAT_WS('', {$columns[$table]}) FROM $table WHERE id = ?", [(int) $key]);
    }

    /** The records of one type; ends inside WHERE. */
    private static function select(string $type): string
    {
        $alias = self::ALIASES[$type];
        [$name, $path, $image, $from] = match ($type) {
            'product' => ['p.name', "CONCAT('/product/', p.slug)", 'p.image', 'products p JOIN categories c ON c.id = p.category_id WHERE ' . ProductCards::VISIBLE],
            'category' => [
                'c.name', "CONCAT('/category/', IF(pc.id IS NULL, '', CONCAT(pc.slug, '/')), c.slug)", 'c.image',
                'categories c LEFT JOIN categories pc ON pc.id = c.parent_id WHERE c.is_active = 1 AND (pc.id IS NULL OR pc.is_active = 1)',
            ],
            'collection' => ['cl.name', "CONCAT('/collection/', cl.slug)", 'cl.image', 'collections cl WHERE cl.is_active = 1'],
            'exam', 'class', 'course' => ['t.name', "CONCAT('/$type/', t.slug)", 'NULL', "terms t WHERE t.is_active = 1 AND t.type = '$type'"],
            'brand', 'publisher' => ['b.name', "CONCAT('/brand/', b.slug)", 'b.logo', "brands b WHERE b.is_active = 1 AND b.kind = '$type'"],
            'author' => ['a.name', "CONCAT('/author/', a.slug)", 'a.photo', 'authors a WHERE a.is_active = 1'],
            'post' => ['bp.title', "CONCAT('/blog/', bp.slug)", 'bp.cover', "blog_posts bp WHERE bp.status = 'published' AND bp.published_at <= NOW()"],
            'page' => [
                'pg.title', 'CASE pg.slug ' . implode(' ', array_map(static fn (string $slug, string $path): string => "WHEN '$slug' THEN '$path'", array_keys(Sitemap::PAGE_PATHS), Sitemap::PAGE_PATHS)) . ' END',
                'NULL', "pages pg WHERE pg.is_active = 1 AND pg.slug IN ('" . implode("','", array_keys(Sitemap::PAGE_PATHS)) . "')",
            ],
        };
        $text = 'COLLATE utf8mb4_unicode_ci';
        return "SELECT '$type' $text AS type, CAST($alias.id AS CHAR) $text AS record_key, $name AS name, $path $text AS path, $alias.seo_title, $alias.seo_description, $image AS image FROM $from";
    }

    /** @return array{string, list<string>} */
    private static function routes(): array
    {
        $selects = $params = [];
        $select = "SELECT 'route' COLLATE utf8mb4_unicode_ci AS type, " . implode(', ', array_map(
            static fn (string $column): string => "? COLLATE utf8mb4_unicode_ci AS $column",
            ['record_key', 'name', 'path', 'seo_title', 'seo_description', 'image'],
        ));
        $fixed = array_map(static fn (string $path, string $name): array => ['path' => $path, 'name' => $name], array_keys(self::ROUTES), self::ROUTES);
        $landing = array_map(static fn (array $page): array => [
            'path' => "/p/{$page['slug']}", 'name' => $page['title'], 'title' => $page['seo_title'], 'description' => $page['seo_description'], 'image' => $page['og_image'],
        ], Design::pages());
        foreach ([...$fixed, ...$landing] as $page) {
            $selects[] = $select;
            array_push($params, $page['path'], $page['name'], $page['path'], $page['title'] ?? null, $page['description'] ?? null, $page['image'] ?? null);
        }
        return [implode(' UNION ALL ', $selects), $params];
    }

    /** @return array<int, array<string, ?string>> by id */
    private static function details(string $table, array $ids, array $used): array
    {
        $in = 'IN (' . Db::in($ids) . ')';
        $wants = static fn (string $variable): bool => in_array($variable, $used, true);
        $text = static fn (string $columns): string => "LEFT(COALESCE($columns), 2000) AS summary";
        $rows = match ($table) {
            'products' => Db::all(
                'SELECT p.id, ' . $text("NULLIF(p.short_description, ''), NULLIF(p.subtitle, ''), p.description") . ", c.name AS category, b.name AS brand, pb.edition, pb.isbn13 AS isbn,
                    (SELECT GROUP_CONCAT(a.name ORDER BY pa.sort_order, a.name SEPARATOR '|') FROM product_authors pa JOIN authors a ON a.id = pa.author_id WHERE pa.product_id = p.id) AS author,
                    (SELECT t.name FROM product_terms pt JOIN terms t ON t.id = pt.term_id AND t.type = 'exam' WHERE pt.product_id = p.id ORDER BY t.sort_order, t.id LIMIT 1) AS exam
                 FROM products p JOIN categories c ON c.id = p.category_id LEFT JOIN brands b ON b.id = p.brand_id LEFT JOIN product_books pb ON pb.product_id = p.id WHERE p.id $in",
                $ids,
            ),
            'categories' => Db::all('SELECT c.id, ' . $text("NULLIF(c.description, ''), c.tagline") . ", pc.name AS parent FROM categories c LEFT JOIN categories pc ON pc.id = c.parent_id WHERE c.id $in", $ids),
            'collections' => Db::all('SELECT id, ' . $text("NULLIF(description, ''), tagline") . " FROM collections WHERE id $in", $ids),
            'terms' => Db::all('SELECT id, ' . $text("NULLIF(description, ''), tagline") . " FROM terms WHERE id $in", $ids),
            'brands' => Db::all('SELECT id, ' . $text('description') . " FROM brands WHERE id $in", $ids),
            'authors' => Db::all('SELECT id, ' . $text('bio') . " FROM authors WHERE id $in", $ids),
            'pages' => Db::all('SELECT id, ' . $text('body') . " FROM pages WHERE id $in", $ids),
            'blog_posts' => Db::all('SELECT id, ' . $text("NULLIF(excerpt, ''), body") . ", author_name AS author, topic FROM blog_posts WHERE id $in", $ids),
        };
        $rows = array_column($rows, null, 'id');
        $prices = $table === 'products' && $wants('price') ? Pricing::forProducts($ids) : [];
        $counts = $wants('count') ? self::counts($table, $ids) : [];
        foreach ($rows as $id => $row) {
            $rows[$id]['summary'] = Patterns::excerpt($row['summary']);
            if ($table === 'products') {
                $authors = explode('|', $row['author'] ?? '');
                $rows[$id]['author'] = implode(', ', array_slice($authors, 0, 2)) . (count($authors) > 2 ? ' and others' : '');
                $rows[$id]['isbn'] = Isbn::shown($row['isbn']);
                $rows[$id]['price'] = isset($prices[$id]) ? Money::format($prices[$id]['price']) : null;
            }
            if ($wants('count')) {
                $rows[$id]['count'] = ($counts[$id] ?? 0) > 0 ? (string) $counts[$id] : null;
            }
            unset($rows[$id]['id']);
        }
        return $rows;
    }

    /** @return array<int, int> visible products by record id */
    private static function counts(string $table, array $ids): array
    {
        if ($table === 'categories') {
            return array_combine($ids, array_map(static fn (int $id): int => CategoryTree::find($id)['product_count'] ?? 0, $ids));
        }
        if ($table === 'collections') {
            return array_column(Collections::list(), 'product_count', 'id');
        }
        $visible = 'JOIN products p ON p.id = l.product_id JOIN categories c ON c.id = p.category_id WHERE ' . ProductCards::VISIBLE;
        $in = 'IN (' . Db::in($ids) . ')';
        return match ($table) {
            'terms' => Db::pairs("SELECT l.term_id, COUNT(*) FROM product_terms l $visible AND l.term_id $in GROUP BY l.term_id", $ids),
            'authors' => Db::pairs("SELECT l.author_id, COUNT(*) FROM product_authors l $visible AND l.author_id $in GROUP BY l.author_id", $ids),
            'brands' => Db::pairs('SELECT p.brand_id, COUNT(*) FROM products p JOIN categories c ON c.id = p.category_id WHERE ' . ProductCards::VISIBLE . " AND p.brand_id $in GROUP BY p.brand_id", $ids),
            default => [],
        };
    }
}
