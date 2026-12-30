<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Support\CategoryTree;
use Gimt\Support\Pricing;
use Gimt\Support\ProductCards;

/**
 * Filter options with counts. Each group ignores its own filter, so choosing one brand still shows the others.
 * Options that are chosen stay in the list even when nothing matches them any more.
 */
final class Facets
{
    private const LIMIT = 60;
    private const TERM_KEYS = ['class' => 'classes', 'course' => 'courses', 'exam' => 'exams', 'subject' => 'subjects', 'board' => 'boards', 'language' => 'languages'];
    private const TYPE_NAMES = ['physical' => 'Printed books & products', 'digital' => 'E-books & digital'];

    private function __construct(private readonly ProductFilter $filter)
    {
    }

    /** Facets in api.ts */
    public static function for(ProductFilter $filter): array
    {
        $build = static fn (): array => (new self($filter))->build();
        $key = $filter->cacheKey();
        return $key === null ? $build() : FileCache::remember("catalog:facets-$key", 60, $build);
    }

    private function build(): array
    {
        return [
            'categories' => $this->categories(),
            'brands' => $this->options('brand', 'b.id', 'b.slug, b.name', '', 'b.is_active = 1', 'count DESC, b.name', 'SELECT slug, name FROM brands WHERE is_active = 1 AND slug'),
            'authors' => $this->options(
                'author', 'a.id', 'a.slug, a.name', 'JOIN product_authors pa ON pa.product_id = p.id JOIN authors a ON a.id = pa.author_id',
                'a.is_active = 1', 'count DESC, a.name', 'SELECT slug, name FROM authors WHERE is_active = 1 AND slug',
            ),
            ...$this->terms(),
            'types' => array_map(
                static fn (array $row): array => ['slug' => $row['slug'], 'name' => self::TYPE_NAMES[$row['slug']], 'count' => $row['count']],
                $this->options('type', 'p.type', 'p.type AS slug', '', '1', 'p.type', null),
            ),
            'price' => $this->price(),
            'has_ratings' => (bool) Db::value("SELECT EXISTS (SELECT 1 FROM products WHERE status = 'active' AND rating_count > 0)"),
        ];
    }

    /**
     * Without a chosen category: the top categories. Otherwise the subcategories next to (or below) the chosen ones.
     *
     * @return list<array{slug: string, name: string, count: int}>
     */
    private function categories(): array
    {
        [$where, $params] = $this->filter->where(['category']);
        $counts = Db::pairs('SELECT p.category_id, COUNT(*) FROM ' . ProductCards::FROM . ' WHERE ' . ProductCards::VISIBLE . " AND $where GROUP BY p.category_id", $params);
        $chosen = $this->filter->chosen('category');
        $nodes = [];
        foreach ($chosen as $slug) {
            for ($row = CategoryTree::find($slug); $row !== null && $row['parent_id'] !== null; $row = CategoryTree::find($row['parent_id']));
            $nodes += $row === null ? [] : array_column(CategoryTree::node($row['id'])['children'], null, 'id');
        }
        $options = [];
        foreach ($nodes ?: CategoryTree::tree() as $node) {
            $count = array_sum(array_intersect_key($counts, array_flip(CategoryTree::descendantIds($node['id']))));
            if ($count > 0 || in_array($node['slug'], $chosen, true)) {
                $options[] = ['slug' => $node['slug'], 'name' => $node['name'], 'count' => $count];
            }
        }
        return $options;
    }

    /** Term types without a chosen filter share one query. */
    private function terms(): array
    {
        $groups = array_fill_keys(self::TERM_KEYS, []);
        $all = array_filter(ProductFilter::TERM_TYPES, Terms::isOn(...));
        $open = array_filter($all, fn (string $type): bool => $this->filter->chosen($type) === []);
        foreach ([$open, ...array_map(static fn (string $t): array => [$t], array_diff($all, $open))] as $types) {
            if ($types === []) {
                continue;
            }
            $in = "'" . implode("','", $types) . "'";
            $rows = $this->options(
                count($types) === 1 ? reset($types) : null, 't.id', 't.type, t.slug, t.name', 'JOIN product_terms pt ON pt.product_id = p.id JOIN terms t ON t.id = pt.term_id',
                "t.is_active = 1 AND t.type IN ($in)", 't.sort_order, t.name', "SELECT type, slug, name FROM terms WHERE is_active = 1 AND type IN ($in) AND slug", self::LIMIT * count($types),
            );
            foreach ($rows as $row) {
                $groups[self::TERM_KEYS[$row['type']]][] = ['slug' => $row['slug'], 'name' => $row['name'], 'count' => $row['count']];
            }
        }
        return $groups;
    }

    /** @return array{min: float, max: float} whole rupees that enclose every price */
    private function price(): array
    {
        [$where, $params] = $this->filter->where(['min_price', 'max_price']);
        $row = Db::one(
            'SELECT FLOOR(MIN(' . Pricing::PRICE . ')) AS low, CEIL(MAX(' . Pricing::PRICE . ')) AS high FROM ' . ProductCards::FROM . ' WHERE ' . ProductCards::VISIBLE . " AND $where",
            $params,
        );
        return ['min' => (float) $row['low'], 'max' => (float) $row['high']];
    }

    /**
     * @param string|null $key the filter this group ignores
     * @param string|null $lookup finds the names of chosen options that match nothing; the slug list is appended
     */
    private function options(?string $key, string $groupBy, string $columns, string $join, string $condition, string $order, ?string $lookup, int $limit = self::LIMIT): array
    {
        [$where, $params] = $this->filter->where($key === null ? [] : [$key]);
        $rows = Db::all(
            "SELECT $columns, COUNT(*) AS count FROM " . ProductCards::FROM . " $join WHERE " . ProductCards::VISIBLE . " AND $condition AND $where GROUP BY $groupBy ORDER BY $order LIMIT $limit",
            $params,
        );
        $missing = $key === null || $lookup === null ? [] : array_values(array_diff($this->filter->chosen($key), array_column($rows, 'slug')));
        foreach ($missing === [] ? [] : Db::all("$lookup IN (" . Db::in($missing) . ')', $missing) as $row) {
            $rows[] = $row + ['count' => 0];
        }
        return $rows;
    }
}
