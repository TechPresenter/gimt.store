<?php
declare(strict_types=1);

namespace Gimt\Store\Catalog;

use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Support\CategoryTree;
use Gimt\Support\Format;
use Gimt\Support\Money;
use Gimt\Support\Pricing;
use Gimt\Support\Search\SearchResult;

/**
 * Turns ProductQuery values into SQL for ProductCards::FROM (aliases p, c, b, dl). Values of one key are
 * alternatives, different keys all have to match. Unknown slugs match nothing.
 *
 * Collection rules and home section settings use the same keys, plus "flag" (one of FLAGS).
 */
final class ProductFilter
{
    public const TERM_TYPES = ['class', 'course', 'exam', 'subject', 'board', 'language'];
    public const SORTS = ['relevance', 'popular', 'newest', 'price_asc', 'price_desc', 'rating', 'discount'];
    public const FLAGS = ['is_new', 'is_bestseller', 'is_trending', 'is_featured'];
    /** Keys a collection rule or home section may use. */
    public const RULES = ['category', 'brand', 'author', ...self::TERM_TYPES, 'type', 'flag', 'is_combo', 'min_price', 'max_price', 'min_rating', 'min_discount', 'in_stock'];

    private const IN_STOCK = "(p.type = 'digital' OR p.stock_qty > 0)";
    private const POPULAR = self::IN_STOCK . ' DESC, p.sold_count DESC, p.rating_count DESC, p.id DESC';
    private const ORDER = [
        'newest' => 'COALESCE(p.published_at, p.created_at) DESC, p.id DESC',
        'price_asc' => Pricing::PRICE . ', p.sold_count DESC, p.id',
        'price_desc' => Pricing::PRICE . ' DESC, p.sold_count DESC, p.id',
        'rating' => 'p.rating_avg DESC, p.rating_count DESC, p.id DESC',
        'discount' => Pricing::DISCOUNT_PERCENT . ' DESC, p.sold_count DESC, p.id DESC',
    ];

    public readonly ?string $didYouMean;
    public readonly ?string $q;
    /** The search found every word as typed: no correction, no "any of the words". */
    public readonly bool $isExact;
    /** No product has all the words of the search; these have some of them. */
    public readonly bool $isPartial;

    /** @var array<string, array{string, list<mixed>}> key => [SQL, parameters] */
    private array $conditions = [];
    /** @var array<string, list<string>> chosen slugs of the multi-value filters */
    private array $chosen = [];
    /** Used when the shopper picks no sort; "relevance" when the collection or search has its own order. */
    private string $defaultSort = 'popular';
    /** @var array{string, list<mixed>}|null */
    private ?array $relevance = null;

    /** @param array<string, mixed> $values */
    public function __construct(array $values)
    {
        $this->q = isset($values['q']) ? (string) $values['q'] : null;
        $result = $this->q === null ? null : $this->search($this->q);
        $this->didYouMean = $result?->didYouMean;
        $this->isExact = $result?->isExact() ?? false;
        $this->isPartial = $result !== null && $result->partial && $result->ids !== [];
        if (isset($values['collection'])) {
            $this->collection((string) $values['collection']);
        }
        $this->applyRules($values);
        if (in_array($values['sort'] ?? null, self::SORTS, true) && $this->q === null) {
            $this->defaultSort = $values['sort'];
        }
    }

    public static function fromRequest(Request $request): self
    {
        $values = [];
        foreach (['category', 'brand', 'author', ...self::TERM_TYPES] as $key) {
            $values[$key] = $request->csv($key);
        }
        return new self(array_filter($values + [
            'q' => $request->query('q'),
            'collection' => $request->query('collection'),
            'type' => $request->enum('type', ['physical', 'digital']),
            'is_combo' => $request->bool('is_combo'),
            'min_price' => $request->float('min_price'),
            'max_price' => $request->float('max_price'),
            'min_rating' => $request->float('min_rating', max: 5),
            'min_discount' => $request->int('min_discount', max: 100),
            'in_stock' => $request->bool('in_stock'),
        ], static fn (mixed $v): bool => $v !== null && $v !== [] && $v !== false));
    }

    /**
     * @param list<string> $except keys to leave out, so that a facet ignores its own filter
     * @return array{string, list<mixed>}
     */
    public function where(array $except = []): array
    {
        $used = array_diff_key($this->conditions, array_flip($except));
        return [$used === [] ? '1' : implode(' AND ', array_column($used, 0)), array_merge([], ...array_column($used, 1))];
    }

    /** The shopper chose filters on top of the search words. */
    public function narrowsSearch(): bool
    {
        return array_diff_key($this->conditions, ['q' => 1]) !== [];
    }

    /** @return list<string> */
    public function chosen(string $key): array
    {
        return $this->chosen[$key] ?? [];
    }

    /** The sort that really applies: "relevance" means "popular" when there is nothing to be relevant to. */
    public function sort(?string $wanted): string
    {
        $sort = $wanted ?? $this->defaultSort;
        return $sort === 'relevance' && $this->relevance === null ? 'popular' : $sort;
    }

    /** @return array{string, list<mixed>} */
    public function order(string $sort): array
    {
        return match (true) {
            $sort === 'relevance' && $this->relevance !== null => $this->relevance,
            isset(self::ORDER[$sort]) => [self::ORDER[$sort], []],
            default => [self::POPULAR, []],
        };
    }

    /** Names the same result set, or null when free text or prices make caching pointless. */
    public function cacheKey(): ?string
    {
        return $this->q !== null || isset($this->conditions['min_price']) || isset($this->conditions['max_price']) ? null : sha1(serialize($this->conditions));
    }

    private function search(string $q): SearchResult
    {
        $result = SearchQuery::run($q);
        $ids = implode(',', $result->ids) ?: '0';
        $this->conditions['q'] = ["p.id IN ($ids)", []];
        $this->relevance = ["p.name = ? DESC, FIELD(p.id, $ids)", [$result->didYouMean ?? $q]];
        $this->defaultSort = 'relevance';
        return $result;
    }

    private function collection(string $slug): void
    {
        $row = Db::one('SELECT id, mode, rules FROM collections WHERE slug = ? AND is_active = 1', [$slug]);
        if ($row === null) {
            $this->conditions['collection'] = ['0', []];
        } elseif ($row['mode'] === 'manual') {
            $this->conditions['collection'] = ['p.id IN (SELECT cp.product_id FROM collection_products cp WHERE cp.collection_id = ?)', [$row['id']]];
            $this->relevance ??= ['(SELECT cp.sort_order FROM collection_products cp WHERE cp.collection_id = ? AND cp.product_id = p.id), p.sold_count DESC, p.id', [$row['id']]];
            $this->defaultSort = 'relevance';
        } else {
            $rules = Format::json($row['rules']);
            $this->conditions['collection'] = (new self(array_diff_key($rules, ['collection' => 1, 'q' => 1])))->where();
            if ($this->q === null && in_array($rules['sort'] ?? null, self::SORTS, true)) {
                $this->defaultSort = $rules['sort'];
            }
        }
    }

    private function applyRules(array $values): void
    {
        foreach (array_intersect_key($values, array_flip(self::RULES)) as $key => $value) {
            $slugs = is_array($value) ? array_values($value) : array_map('trim', explode(',', (string) $value));
            $condition = match ($key) {
                'category' => self::categories($slugs),
                'brand' => ['b.is_active = 1 AND b.slug IN (' . Db::in($slugs) . ')', $slugs],
                'author' => ['p.id IN (SELECT pa.product_id FROM product_authors pa JOIN authors a ON a.id = pa.author_id WHERE a.is_active = 1 AND a.slug IN (' . Db::in($slugs) . '))', $slugs],
                'type' => ['p.type = ?', [$value]],
                'flag' => [in_array($value, self::FLAGS, true) ? "p.$value = 1" : '0', []],
                'is_combo' => $value ? ['p.is_combo = 1', []] : null,
                'in_stock' => $value ? [self::IN_STOCK, []] : null,
                'min_price' => [Pricing::PRICE . ' >= ?', [Money::decimal(Money::paise((float) $value))]],
                'max_price' => [Pricing::PRICE . ' <= ?', [Money::decimal(Money::paise((float) $value))]],
                'min_rating' => ['p.rating_avg >= ?', [(string) (float) $value]],
                'min_discount' => [Pricing::DISCOUNT_PERCENT . ' >= ?', [(int) $value]],
                default => ['p.id IN (SELECT pt.product_id FROM product_terms pt JOIN terms t ON t.id = pt.term_id WHERE t.is_active = 1 AND t.type = ? AND t.slug IN (' . Db::in($slugs) . '))', [$key, ...$slugs]],
            };
            if ($condition !== null) {
                $this->conditions[$key] = $condition;
                $this->chosen[$key] = $slugs;
            }
        }
    }

    /** @return array{string, list<int>} */
    private static function categories(array $slugs): array
    {
        $ids = array_values(array_unique(array_merge([], ...array_map(static fn (string $slug): array => CategoryTree::descendantIds($slug), $slugs))));
        return ['p.category_id IN (' . Db::in($ids) . ')', $ids];
    }
}
