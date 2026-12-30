<?php
declare(strict_types=1);

namespace Gimt\Store\Content;

use Gimt\Core\Db;
use Gimt\Store\Catalog\Brands;
use Gimt\Store\Catalog\ProductFilter;
use Gimt\Store\Catalog\Terms;
use Gimt\Store\Reviews\Reviews;
use Gimt\Support\CategoryTree;
use Gimt\Support\ProductCards;

/**
 * SectionData in design.ts: the products, categories, reviews… that sections show. Every product source is asked once for its
 * ids and all product cards come from one query, so a long page costs little more than a short one.
 */
final class SectionData
{
    /** Product sources that are not a category, collection, term or brand => rules of ProductFilter. */
    private const RULES = [
        'bestsellers' => ['flag' => 'is_bestseller'],
        'new' => ['flag' => 'is_new', 'sort' => 'newest'],
        'trending' => ['flag' => 'is_trending'],
        'combos' => ['is_combo' => true],
        'discount' => ['min_discount' => 1, 'sort' => 'discount'],
    ];

    /** @var array<string, list<int>> source => product ids in order */
    private array $ids = [];
    /** @var array<int, array> ProductCard by product id */
    private array $cards = [];
    /** @var array<string, mixed> what several sections share */
    private array $shared = [];

    /** @param list<array> $sections complete sections of the design document */
    private function __construct(array $sections)
    {
        $sources = $limits = [];
        foreach ($sections as ['type' => $type, 'settings' => $settings]) {
            foreach (match ($type) {
                'products' => [$settings['source']],
                'bestsellers' => array_column($settings['tabs'], 'source'),
                default => [],
            } as $source) {
                $key = self::key($source);
                $sources[$key] = $source;
                $limits[$key] = max($limits[$key] ?? 0, $source['limit']);
            }
        }
        foreach ($sources as $key => $source) {
            $this->ids[$key] = self::find($source, $limits[$key]);
        }
        $this->cards = $sources === [] ? [] : array_column(ProductCards::byIds(array_merge(...array_values($this->ids))), null, 'id');
    }

    /** @param list<array> $sections @return array<string, array> section id => SectionData */
    public static function load(array $sections): array
    {
        $loader = new self($sections);
        return array_combine(array_column($sections, 'id'), array_map($loader->of(...), $sections));
    }

    /** The result of load() for one section; "tabs" is an object even when it is empty. */
    public static function forJson(array $data): object
    {
        return (object) ((isset($data['tabs']) ? ['tabs' => (object) $data['tabs']] : []) + $data);
    }

    private function of(array $section): array
    {
        $settings = $section['settings'];
        return match ($section['type']) {
            'products' => ['products' => $this->products($settings['source'])],
            'bestsellers' => [
                'tabs' => array_map($this->products(...), array_column($settings['tabs'], 'source', 'id')),
                'deal' => $settings['show_deal'] ? $this->once('deal', Promotions::dealOfDay(...)) : null,
            ],
            'books_by_exam' => ['exams' => array_slice(Terms::list('exam'), 0, $settings['limit'])],
            'shop_by_goal' => [
                'classes' => $settings['show_classes'] ? Terms::list('class') : [],
                'courses' => $settings['show_courses'] ? Terms::list('course') : [],
                'exams' => $settings['show_exams'] ? Terms::list('exam') : [],
            ],
            'shop_by_category' => $settings['source'] === 'catalog'
                ? ['categories' => array_map(static fn (array $category): array => ['children' => []] + $category, CategoryTree::tree(menuOnly: true))]
                : [],
            'brands' => ['brands' => $this->some('brands', $settings['limit'], static fn (): array => Brands::list(featuredOnly: true, limit: 24))],
            'offers' => ['coupons' => $this->some('coupons', $settings['limit'], static fn (): array => Promotions::coupons(12))],
            'reviews' => ['reviews' => $this->some('reviews', $settings['limit'], static fn (): array => Reviews::featured(12))],
            'blog_posts' => ['posts' => $this->some('posts', $settings['limit'], static fn (): array => Posts::latest(9))],
            default => [],
        };
    }

    /** @return list<array> ProductCard[] */
    private function products(array $source): array
    {
        $ids = array_slice($this->ids[self::key($source)], 0, $source['type'] === 'manual' ? null : $source['limit']);
        return array_values(array_filter(array_map(fn (int $id): ?array => $this->cards[$id] ?? null, $ids)));
    }

    /** Products in display order. Those picked by hand are all shown. @return list<int> */
    private static function find(array $source, int $limit): array
    {
        ['type' => $type, 'slug' => $slug, 'sort' => $sort] = $source;
        if ($type === 'manual' && $sort === 'default') {
            return $source['ids'];
        }
        $filter = new ProductFilter(($sort === 'default' ? [] : ['sort' => $sort]) + (self::RULES[$type] ?? ($type === 'manual' ? [] : [$type => $slug ?? ''])));
        [$where, $params] = $type === 'manual' ? ['p.id IN (' . Db::in($source['ids']) . ')', $source['ids']] : $filter->where();
        [$order, $orderParams] = $filter->order($filter->sort(null));
        return Db::column(
            'SELECT p.id FROM ' . ProductCards::FROM . ' WHERE ' . ProductCards::VISIBLE . " AND ($where) ORDER BY $order LIMIT ?",
            [...$params, ...$orderParams, $type === 'manual' ? count($source['ids']) : $limit],
        );
    }

    private static function key(array $source): string
    {
        return json_encode([$source['type'], $source['slug'], $source['sort'], $source['type'] === 'manual' ? $source['ids'] : []]);
    }

    private function some(string $name, int $limit, callable $load): array
    {
        return array_slice($this->once($name, $load), 0, $limit);
    }

    private function once(string $name, callable $load): mixed
    {
        return array_key_exists($name, $this->shared) ? $this->shared[$name] : $this->shared[$name] = $load();
    }
}
