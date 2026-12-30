<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Admin\Inventory\StockState;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Audit;
use Gimt\Support\Format;
use Gimt\Support\Isbn;
use Gimt\Support\Money;
use Gimt\Support\Search\SearchIndexer;
use Gimt\Support\Uploads;

final class ProductController
{
    public const SORTS = [
        'newest' => 'p.id DESC',
        'updated' => 'p.updated_at DESC, p.id DESC',
        'name' => 'p.name, p.id',
        'price_asc' => 'p.price, p.id',
        'price_desc' => 'p.price DESC, p.id DESC',
        'stock_asc' => "p.type = 'digital', p.stock_qty, p.id",
        'stock_desc' => "p.type = 'digital', p.stock_qty DESC, p.id",
        'best_selling' => 'p.sold_count DESC, p.id',
    ];
    private const FLAGS = ['is_featured', 'is_bestseller', 'is_trending', 'is_new', 'is_combo', 'is_book'];
    private const FROM = 'products p ' . CategoryFilter::JOINS . ' LEFT JOIN brands b ON b.id = p.brand_id LEFT JOIN product_books pb ON pb.product_id = p.id';

    public function index(Request $request): Response
    {
        return self::filtered($request)->respond(
            'p.id, p.type, p.is_book, p.sku, pb.isbn13, p.name, p.slug, p.image, p.category_id, c.name AS category_name, b.name AS brand, p.mrp, p.price,
             p.stock_qty, p.low_stock_threshold, p.status, p.sold_count, p.updated_at',
            self::FROM,
            static fn (array $row): array => [
                'id' => $row['id'],
                'type' => $row['type'],
                'is_book' => (bool) $row['is_book'],
                'sku' => $row['sku'],
                'isbn13' => $row['isbn13'],
                'name' => $row['name'],
                'slug' => $row['slug'],
                'image' => $row['image'],
                'category' => ['id' => $row['category_id'], 'name' => $row['category_name']],
                'brand' => $row['brand'],
                'mrp' => Format::money($row['mrp']),
                'price' => Format::money($row['price']),
                'stock_qty' => $row['stock_qty'],
                'low_stock_threshold' => $row['low_stock_threshold'],
                'status' => $row['status'],
                'sold_count' => $row['sold_count'],
                'updated_at' => Format::iso($row['updated_at']),
            ],
        );
    }

    public function show(Request $request, int $id): Response
    {
        return Response::json(ProductData::one($id));
    }

    public function store(Request $request): Response
    {
        $input = ProductForm::check($request->body());
        $id = Write::run($request, 'product.create', null, "Added {$input['name']}", static fn (): int => ProductWriter::create($input, $request->admin['id']));
        ContentChange::products([$id]);
        return Response::json(ProductData::one($id), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $before = ProductData::one($id);
        $input = ProductForm::check($request->fill($before)->body(), $before);
        Write::run($request, 'product.update', $id, "Updated {$input['name']}" . self::priceNote($before, $input), static fn () => ProductWriter::update($before, $input));
        ContentChange::products([$id], $before['url']);
        return Response::json(ProductData::one($id));
    }

    /** Products with orders, purchases or a place in a combo are archived instead, so history stays readable. */
    public function destroy(Request $request, int $id): Response
    {
        $result = self::remove($request, [$id]) ?? throw ApiException::notFound('This product no longer exists.');
        return Response::json($result + ['message' => $result['deleted'] === 1
            ? 'The product was deleted.'
            : 'This product is part of past orders, purchases or combos, so it was archived instead. It is no longer sold.']);
    }

    /** A draft copy without stock, ISBN, files or sales figures. */
    public function duplicate(Request $request, int $id): Response
    {
        $source = ProductData::one($id);
        $copy = [
            'name' => mb_substr($source['name'], 0, 193) . ' (copy)',
            'sku' => self::freeSku($source['sku']),
            'slug' => null,
            'status' => 'draft',
            'stock_qty' => 0,
            'book' => $source['book'] === null ? null : ['isbn13' => null, 'isbn10' => null] + $source['book'],
        ] + $source;
        $newId = Write::run($request, 'product.duplicate', null, "Duplicated {$source['name']}", static fn (): int => ProductWriter::create($copy, $request->admin['id']));
        ContentChange::products([$newId]);
        return Response::json(ProductData::one($newId), status: 201);
    }

    public function bulk(Request $request): Response
    {
        ['ids' => $ids, 'action' => $action] = $request->validate(['ids' => 'required|array|max:200', 'ids.*' => 'required|int', 'action' => 'required|in:activate,archive,draft,delete']);
        if ($action === 'delete') {
            return Response::json(['updated' => 0] + (self::remove($request, $ids) ?? ['deleted' => 0, 'archived' => 0]));
        }
        $status = ['activate' => 'active', 'archive' => 'archived', 'draft' => 'draft'][$action];
        $updated = Db::tx(static function () use ($request, $action, $status, $ids): int {
            $empty = $status === 'active' ? Downloads::withoutFile($ids) : [];
            if ($empty !== []) {
                $names = implode(', ', array_slice($empty, 0, 3)) . (count($empty) > 3 ? ' and ' . (count($empty) - 3) . ' more' : '');
                throw ApiException::conflict("There is no file to download yet for $names. Upload the files first.");
            }
            $updated = Db::exec(
                'UPDATE products SET published_at = IF(? = 1, COALESCE(published_at, NOW()), published_at), status = ? WHERE status <> ? AND id IN (' . Db::in($ids) . ')',
                [(int) ($status === 'active'), $status, $status, ...$ids],
            );
            Audit::log($request, "product.bulk_$action", 'product', null, "Set $updated products to $status", ['ids' => $ids]);
            return $updated;
        });
        ContentChange::products($ids);
        return Response::json(['updated' => $updated, 'deleted' => 0, 'archived' => 0]);
    }

    /** The filtered list in the import format, or with ?template=1 one sample row to fill in. */
    public function export(Request $request): Response
    {
        if ($request->bool('template')) {
            return Response::csv('product-import-template.csv', ProductCsv::COLUMNS, [ProductCsv::SAMPLE]);
        }
        $ids = array_column(self::filtered($request)->first(ProductCsv::MAX_EXPORT, 'p.id', self::FROM), 'id');
        return Response::csv('products-' . date('Y-m-d') . '.csv', ProductCsv::COLUMNS, ProductCsv::rows($ids));
    }

    public function import(Request $request): Response
    {
        $file = $request->file('file') ?? throw ApiException::validation(['file' => 'Choose a CSV file.']);
        $dryRun = $request->bool('dry_run') || $request->validate(['dry_run' => 'bool'])['dry_run'];
        $import = new ProductImport($request->admin['id'], $dryRun);
        $result = $import->run(Uploads::checked($file, 10));
        if (!$dryRun && $result['created'] + $result['updated'] > 0) {
            $refused = count($result['errors']);
            Audit::log($request, 'product.import', 'product', null, "Imported products: {$result['created']} added, {$result['updated']} updated, $refused rows refused");
        }
        return Response::json($result);
    }

    private static function filtered(Request $request): ListQuery
    {
        $flag = $request->enum('flag', self::FLAGS);
        $stock = $request->enum('stock', array_keys(StockState::SQL));
        $isbn = Isbn::to13($request->query('q') ?? '');
        $list = CategoryFilter::apply(ListQuery::from($request), $request->query('category'))
            ->filter('p.type', $request->enum('type', ['physical', 'digital']))
            ->filter('p.status', $request->enum('status', ['draft', 'active', 'archived']))
            ->filter(ctype_digit($request->query('brand') ?? '') ? 'b.id' : 'b.slug', $request->query('brand'))
            ->where($flag === null ? '1' : "p.$flag = 1")
            ->where($stock === null ? '1' : StockState::SQL[$stock])
            ->sort(self::SORTS, 'newest');
        return $isbn === null ? $list->search('p.name', 'p.sku', 'p.search_text') : $list->where('pb.isbn13 = ?', [$isbn]);
    }

    /**
     * @param list<int> $ids
     * @return array{deleted: int, archived: int}|null null when none of the products exists
     */
    private static function remove(Request $request, array $ids): ?array
    {
        [$delete, $archive, $files, $paths] = Db::tx(static function () use ($request, $ids): array {
            // Checkout locks the same rows, so no order can slip in between this check and the delete.
            $products = array_column(Db::all('SELECT id, name, slug FROM products WHERE id IN (' . Db::in($ids) . ') ORDER BY id FOR UPDATE', $ids), null, 'id');
            $found = array_keys($products);
            $in = Db::in($found);
            $archive = Db::column(
                "SELECT product_id FROM order_items WHERE product_id IN ($in) UNION SELECT product_id FROM purchase_items WHERE product_id IN ($in)
                 UNION SELECT product_id FROM product_bundle_items WHERE product_id IN ($in)",
                [...$found, ...$found, ...$found],
            );
            $delete = array_values(array_diff($found, $archive));
            $files = Db::column('SELECT storage_path FROM digital_files WHERE product_id IN (' . Db::in($delete) . ')', $delete);
            Db::update('products', ['status' => 'archived'], ['id' => $archive]);
            Db::delete('products', ['id' => $delete]);
            foreach ($products as $id => $product) {
                [$action, $verb] = in_array($id, $archive, true) ? ['product.archive', 'Archived'] : ['product.delete', 'Deleted'];
                Audit::log($request, $action, 'product', $id, "$verb {$product['name']}");
            }
            return [$delete, $archive, $files, array_map(static fn (int $id): string => "/product/{$products[$id]['slug']}", $delete)];
        });
        if ($delete === [] && $archive === []) {
            return null;
        }
        array_map(Uploads::deleteEbook(...), $files);
        SearchIndexer::remove($delete);
        ContentChange::products($archive, ...$paths);
        return ['deleted' => count($delete), 'archived' => count($archive)];
    }

    private static function freeSku(string $sku): string
    {
        $base = mb_substr($sku, 0, 50) . '-COPY';
        $taken = array_flip(array_map('mb_strtoupper', Db::column('SELECT sku FROM products WHERE sku LIKE ?', [addcslashes($base, '%_\\') . '%'])));
        for ($n = 2, $free = $base; isset($taken[mb_strtoupper($free)]); $n++) {
            $free = "$base-$n";
        }
        return $free;
    }

    private static function priceNote(array $before, array $input): string
    {
        [$old, $new] = [Money::paise($before['price']), Money::paise($input['price'])];
        return $old === $new ? '' : ' (price ' . Money::format($old) . ' to ' . Money::format($new) . ')';
    }
}
