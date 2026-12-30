<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\MediaPath;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Core\Validator;
use Gimt\Store\Catalog\ProductFilter;
use Gimt\Support\Design\References;
use Gimt\Support\Format;
use Gimt\Support\ProductCards;
use Gimt\Support\Slug;

/** Hand-picked ("manual") or automatic ("rule") groups of products. */
final class CollectionController
{
    private const RULES = [
        'name' => 'required|string|max:120',
        'slug' => 'slug|max:140',
        'tagline' => 'string|max:200',
        'description' => 'text|max:5000',
        'image' => 'string',
        'icon' => 'string|max:60',
        'tint' => 'string|max:20',
        'mode' => 'required|in:rule,manual',
        'rules' => 'array',
        'sort_order' => 'int|default:0',
        'is_active' => 'bool|default:1',
        'show_in_menu' => 'bool|default:1',
        'seo_title' => 'string|max:190',
        'seo_description' => 'string|max:320',
    ];
    private const NUMBER_RULES = ['min_price' => 'numeric|min:0', 'max_price' => 'numeric|min:0', 'min_rating' => 'numeric|min:0|max:5', 'min_discount' => 'int|min:0|max:100'];

    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('t.name', 't.slug')
            ->sort(['order' => 't.sort_order, t.name, t.id', 'name' => 't.name, t.id', 'newest' => 't.id DESC'], 'order')
            ->respond('t.*', 'collections t', self::shape(...));
    }

    public function show(Request $request, int $id): Response
    {
        return Response::json(self::one($id));
    }

    public function store(Request $request): Response
    {
        $input = self::input($request);
        $productIds = self::productIds($request);
        $id = self::save($request, null, "Added collection {$input['name']}", static function () use ($input, $productIds): int {
            $id = Db::insert('collections', $input);
            self::setProducts($id, $productIds ?? []);
            return $id;
        });
        ContentChange::published("/collection/{$input['slug']}");
        return Response::json(self::one($id), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $before = Write::find('collections', $id, 'collection');
        $input = self::input($request->fill(['rules' => Format::json($before['rules'])] + $before), $before);
        $productIds = self::productIds($request);
        [$from, $to] = ["/collection/{$before['slug']}", "/collection/{$input['slug']}"];
        self::save($request, $id, "Updated collection {$input['name']}", static function () use ($id, $before, $input, $productIds, $from, $to): void {
            if ($before['is_active'] && !$input['is_active']) {
                References::checkUnused('collection', $before['slug'], 'collection');
            }
            Db::update('collections', $input, ['id' => $id]);
            if ($productIds !== null) {
                self::setProducts($id, $productIds);
            }
            SlugReferences::rename('collection', $before['slug'], $input['slug']);
            ContentChange::moved($from, $to);
        });
        ContentChange::published($from, $to);
        return Response::json(self::one($id));
    }

    public function destroy(Request $request, int $id): Response
    {
        $collection = Write::find('collections', $id, 'collection');
        References::checkUnused('collection', $collection['slug'], 'collection');
        Write::run($request, 'collection.delete', $id, "Deleted collection {$collection['name']}", static fn (): int => Db::delete('collections', ['id' => $id]));
        ContentChange::published("/collection/{$collection['slug']}");
        return Response::json(['ok' => true]);
    }

    private static function save(Request $request, ?int $id, string $summary, callable $change): mixed
    {
        return Write::unique(
            ['uq_collections_slug' => ['slug', 'Another collection already uses this address.']],
            static fn (): mixed => Write::run($request, $id === null ? 'collection.create' : 'collection.update', $id, $summary, $change),
        );
    }

    private static function input(Request $request, ?array $before = null): array
    {
        $input = $request->validate(self::RULES);
        MediaPath::check(['image' => $input['image']]);
        $input['rules'] = $input['mode'] === 'rule' ? self::rules($input['rules']) : null;
        $input['slug'] ??= Slug::unique('collections', $input['name'], $before['id'] ?? null);
        return $input;
    }

    /** Rules use the keys of ProductFilter; blank ones are dropped. */
    private static function rules(array $rules): array
    {
        $known = [...ProductFilter::RULES, 'sort'];
        $unknown = array_diff(array_keys($rules), $known);
        if ($unknown !== []) {
            throw ApiException::validation(['rules' => 'Unknown rule: ' . implode(', ', $unknown) . '.']);
        }
        $spec = self::NUMBER_RULES + [
            'type' => 'in:physical,digital',
            'flag' => 'in:' . implode(',', ProductFilter::FLAGS),
            'sort' => 'in:' . implode(',', ProductFilter::SORTS),
            'is_combo' => 'bool',
            'in_stock' => 'bool',
        ] + array_fill_keys($known, 'string|max:200');
        try {
            $clean = array_filter(Validator::check($rules, $spec), static fn (mixed $value): bool => $value !== null && $value !== false);
        } catch (ApiException $e) {
            throw ApiException::validation(array_combine(array_map(static fn (string $key): string => "rules.$key", array_keys($e->fields)), $e->fields));
        }
        return $clean === [] ? throw ApiException::validation(['rules' => 'Add at least one rule, or choose the products yourself.']) : $clean;
    }

    /** Chosen products in order; null when the request does not mention them. @return list<int>|null */
    private static function productIds(Request $request): ?array
    {
        $input = $request->validate(['product_ids' => 'array|max:500', 'product_ids.*' => 'required|int'], partial: true);
        if (!isset($input['product_ids'])) {
            return null;
        }
        $ids = array_values(array_unique($input['product_ids']));
        if (Db::value('SELECT COUNT(*) FROM products WHERE id IN (' . Db::in($ids) . ')', $ids) !== count($ids)) {
            throw ApiException::validation(['product_ids' => 'One of the products no longer exists. Please refresh the page.']);
        }
        return $ids;
    }

    private static function setProducts(int $id, array $productIds): void
    {
        Db::delete('collection_products', ['collection_id' => $id]);
        Db::insertMany('collection_products', array_map(
            static fn (int $productId, int $i): array => ['collection_id' => $id, 'product_id' => $productId, 'sort_order' => $i],
            $productIds,
            array_keys($productIds),
        ));
    }

    private static function one(int $id): array
    {
        $row = Write::find('collections', $id, 'collection');
        return self::shape($row) + ['products' => $row['mode'] === 'rule' ? [] : Db::all(
            'SELECT p.id, p.name, p.image FROM collection_products cp JOIN products p ON p.id = cp.product_id WHERE cp.collection_id = ? ORDER BY cp.sort_order, p.id',
            [$id],
        )];
    }

    private static function shape(array $row): array
    {
        $rules = Format::json($row['rules']);
        [$where, $params] = $row['mode'] === 'rule'
            ? (new ProductFilter(array_diff_key($rules, ['collection' => 1, 'q' => 1])))->where()
            : ['p.id IN (SELECT product_id FROM collection_products WHERE collection_id = ?)', [$row['id']]];
        return [
            'id' => $row['id'],
            'name' => $row['name'],
            'slug' => $row['slug'],
            'tagline' => $row['tagline'],
            'description' => $row['description'],
            'image' => $row['image'],
            'icon' => $row['icon'],
            'tint' => $row['tint'],
            'product_count' => ProductCards::count($where, $params),
            'seo_title' => $row['seo_title'],
            'seo_description' => $row['seo_description'],
            'mode' => $row['mode'],
            'rules' => $rules === [] ? null : $rules,
            'sort_order' => $row['sort_order'],
            'is_active' => (bool) $row['is_active'],
            'show_in_menu' => (bool) $row['show_in_menu'],
        ];
    }
}
