<?php
declare(strict_types=1);

namespace Gimt\Admin\Inventory;

use Gimt\Admin\Catalog\CategoryFilter;
use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Sales;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Audit;
use Gimt\Support\Format;
use Gimt\Support\Isbn;
use Gimt\Support\Money;
use Gimt\Support\Stock;

/** Stock levels of physical products and their history. */
final class InventoryController
{
    private const FROM = 'products p ' . CategoryFilter::JOINS . ' LEFT JOIN product_books pb ON pb.product_id = p.id';
    private const COLUMNS = 'p.id, p.sku, p.name, p.image, c.name AS category, p.stock_qty, p.low_stock_threshold, p.cost_price';
    private const MOVEMENTS = "stock_movements m JOIN products p ON p.id = m.product_id LEFT JOIN users u ON u.id = m.user_id
        LEFT JOIN orders o ON m.ref_type IN ('order', 'return') AND o.id = m.ref_id
        LEFT JOIN purchases pu ON m.ref_type = 'purchase' AND pu.id = m.ref_id";

    public function index(Request $request): Response
    {
        $state = $request->enum('state', array_keys(StockState::SQL));
        $isbn = Isbn::to13($request->query('q') ?? '');
        $list = CategoryFilter::apply(ListQuery::from($request), $request->query('category'))
            ->where("p.type = 'physical' AND p.status <> 'archived'")
            ->where($state === null ? '1' : StockState::SQL[$state])
            ->sort([
                'stock_asc' => 'p.stock_qty, p.name, p.id',
                'stock_desc' => 'p.stock_qty DESC, p.name, p.id',
                'name' => 'p.name, p.id',
                'value' => 'p.stock_qty * COALESCE(p.cost_price, 0) DESC, p.id',
            ], 'stock_asc');
        $isbn === null ? $list->search('p.name', 'p.sku', 'pb.isbn13') : $list->where('pb.isbn13 = ?', [$isbn]);
        return $list->page(self::shape($list->rows(self::COLUMNS, self::FROM)), $list->count(self::FROM));
    }

    public function movements(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('p.name', 'p.sku', 'm.note', 'o.order_number', 'pu.purchase_number')
            ->filter('m.product_id', $request->int('product_id'))
            ->filter('m.type', $request->enum('type', ['opening', 'purchase', 'sale', 'cancel', 'return', 'adjustment', 'damage']))
            ->dates('m.created_at')
            ->sort(['newest' => 'm.id DESC', 'oldest' => 'm.id'], 'newest')
            ->respond(
                'm.*, p.name AS product_name, p.sku, u.name AS user_name, COALESCE(o.order_number, pu.purchase_number) AS ref',
                self::MOVEMENTS,
                static fn (array $row): array => [
                    'id' => $row['id'],
                    'product' => ['id' => $row['product_id'], 'name' => $row['product_name'], 'sku' => $row['sku']],
                    'type' => $row['type'],
                    'qty' => $row['qty'],
                    'balance_after' => $row['balance_after'],
                    'ref' => $row['ref'],
                    'note' => $row['note'],
                    'by' => $row['user_name'],
                    'created_at' => Format::iso($row['created_at']),
                ],
            );
    }

    public function adjust(Request $request): Response
    {
        $input = $request->validate([
            'product_id' => 'required|int',
            'mode' => 'required|in:add,remove,set',
            'qty' => 'required|int|min:0|max:1000000',
            'type' => 'in:adjustment,damage,purchase|default:adjustment',
            'note' => 'string|max:255',
        ]);
        ['product_id' => $id, 'mode' => $mode, 'qty' => $qty, 'type' => $type] = $input;
        if ($qty === 0 && $mode !== 'set') {
            throw ApiException::validation(['qty' => 'Must be 1 or more.']);
        }
        $product = Write::find('products', $id, 'product');
        Db::tx(static function () use ($request, $input, $product, $id, $mode, $qty, $type): void {
            $current = Stock::lock([$id])[$id]['stock_qty'] ?? throw ApiException::notFound('This product no longer exists.');
            $change = ['add' => $qty, 'remove' => -$qty, 'set' => $qty - $current][$mode];
            if (($type === 'damage' && $change > 0) || ($type === 'purchase' && $change < 0)) {
                throw ApiException::validation(['type' => $type === 'damage' ? 'Damaged goods can only reduce the stock.' : 'A purchase can only add stock.']);
            }
            Audit::note('stock_qty', $current, $current + $change);
            Write::run($request, 'inventory.adjust', $id, "Stock of {$product['name']}: $current to " . ($current + $change) . " ($type)", static fn (): int => Stock::adjust($id, $change, $type, $input['note'], $request->admin['id']));
        });
        ContentChange::published();
        return Response::json(self::one($id));
    }

    public function threshold(Request $request, int $id): Response
    {
        $threshold = $request->validate(['low_stock_threshold' => 'required|int|min:0|max:100000'])['low_stock_threshold'];
        $product = Write::find('products', $id, 'product');
        if ($product['type'] === 'digital') {
            throw ApiException::conflict('Digital products do not carry stock.');
        }
        Audit::note('low_stock_threshold', $product['low_stock_threshold'], $threshold);
        Write::run($request, 'inventory.threshold', $id, "Low-stock level of {$product['name']}: {$product['low_stock_threshold']} to $threshold", static fn (): int => Db::exec(
            'UPDATE products SET low_stock_threshold = ?, updated_at = updated_at WHERE id = ?',
            [$threshold, $id],
        ));
        ContentChange::published();
        return Response::json(self::one($id));
    }

    private static function one(int $id): array
    {
        return self::shape(Db::all('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE p.id = ?', [$id]))[0];
    }

    /** @return list<array> InventoryRow[]; stock without a recorded cost price counts as 0 */
    private static function shape(array $rows): array
    {
        $ids = array_column($rows, 'id');
        $sold = Db::pairs(
            'SELECT oi.product_id, SUM(' . Sales::LINE_UNITS . ') FROM order_items oi JOIN orders o ON o.id = oi.order_id
             WHERE oi.product_id IN (' . Db::in($ids) . ') AND ' . Sales::COUNTED . ' AND o.placed_at >= NOW() - INTERVAL 30 DAY GROUP BY oi.product_id',
            $ids,
        );
        return array_map(static fn (array $row): array => [
            'product_id' => $row['id'],
            'sku' => $row['sku'],
            'name' => $row['name'],
            'image' => $row['image'],
            'category' => $row['category'],
            'stock_qty' => $row['stock_qty'],
            'low_stock_threshold' => $row['low_stock_threshold'],
            'state' => StockState::of($row['stock_qty'], $row['low_stock_threshold']),
            'cost_price' => Format::money($row['cost_price']),
            'stock_value' => Money::rupees(Money::paise($row['cost_price']) * $row['stock_qty']),
            'sold_30d' => (int) ($sold[$row['id']] ?? 0),
        ], $rows);
    }
}
