<?php
declare(strict_types=1);

namespace Gimt\Admin\Vendors;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Counter;
use Gimt\Support\Format;
use Gimt\Support\Money;
use Gimt\Support\Stock;

/** Goods bought from vendors. A draft can be edited; receiving it adds the stock, once and for good. */
final class PurchaseController
{
    private const RULES = [
        'vendor_id' => 'required|int',
        'bill_number' => 'string|max:60',
        'purchase_date' => 'required|date',
        'note' => 'string|max:500',
        'items' => 'required|array|min:1|max:200',
        'items.*.product_id' => 'required|int',
        'items.*.qty' => 'required|int|min:1|max:100000',
        'items.*.unit_cost' => 'required|numeric|min:0',
    ];
    private const MAX_TOTAL = 999_999_999_999; // DECIMAL(12,2) in paise
    private const FROM = 'purchases pu JOIN vendors v ON v.id = pu.vendor_id';
    private const COLUMNS = 'pu.*, v.company, (SELECT COUNT(*) FROM purchase_items i WHERE i.purchase_id = pu.id) AS item_count';

    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('pu.purchase_number', 'pu.bill_number', 'v.company')
            ->filter('pu.status', $request->enum('status', ['draft', 'received', 'cancelled']))
            ->filter('pu.vendor_id', $request->int('vendor_id'))
            ->dates('pu.purchase_date')
            ->sort(['newest' => 'pu.id DESC', 'date' => 'pu.purchase_date DESC, pu.id DESC', 'total' => 'pu.total DESC, pu.id DESC'], 'newest')
            ->respond(self::COLUMNS, self::FROM, self::shape(...));
    }

    public function show(Request $request, int $id): Response
    {
        return Response::json(self::one($id));
    }

    public function store(Request $request): Response
    {
        [$purchase, $items] = self::input($request);
        $id = Db::tx(static function () use ($request, $purchase, $items): int {
            $number = Counter::purchaseNumber();
            return Write::run($request, 'purchase.create', null, "Added purchase $number", static function () use ($request, $purchase, $items, $number): int {
                $id = Db::insert('purchases', $purchase + ['purchase_number' => $number, 'user_id' => $request->admin['id']]);
                self::setItems($id, $items);
                return $id;
            });
        });
        return Response::json(self::one($id), status: 201);
    }

    public function update(Request $request, int $id): Response
    {
        $before = self::one($id);
        [$purchase, $items] = self::input($request->fill(['vendor_id' => $before['vendor']['id']] + $before));
        Db::tx(static function () use ($request, $id, $purchase, $items): void {
            $draft = self::lockDraft($id);
            Write::run($request, 'purchase.update', $id, "Updated purchase {$draft['purchase_number']}", static function () use ($id, $purchase, $items): void {
                Db::update('purchases', $purchase, ['id' => $id]);
                self::setItems($id, $items);
            });
        });
        return Response::json(self::one($id));
    }

    /** Adds the stock and records what the goods cost. */
    public function receive(Request $request, int $id): Response
    {
        Db::tx(static function () use ($request, $id): void {
            $draft = self::lockDraft($id);
            $items = Db::all('SELECT product_id, qty, unit_cost FROM purchase_items WHERE purchase_id = ? ORDER BY product_id', [$id]);
            $products = Stock::lock(array_column($items, 'product_id'));
            Write::run($request, 'purchase.receive', $id, "Received purchase {$draft['purchase_number']}", static function () use ($request, $id, $draft, $items, $products): void {
                foreach ($items as ['product_id' => $productId, 'qty' => $qty, 'unit_cost' => $cost]) {
                    if ($products[$productId]['type'] === 'digital') {
                        throw ApiException::conflict("{$products[$productId]['name']} is a digital product now and cannot be received.");
                    }
                    Stock::adjust($productId, $qty, 'purchase', "Purchase {$draft['purchase_number']}", $request->admin['id'], 'purchase', $id);
                    if (Money::paise($cost) > 0) {
                        Db::exec('UPDATE products SET cost_price = ?, updated_at = updated_at WHERE id = ?', [$cost, $productId]);
                    }
                }
                Db::update('purchases', ['status' => 'received', 'received_at' => date('Y-m-d H:i:s')], ['id' => $id]);
            });
        });
        ContentChange::published();
        return Response::json(self::one($id));
    }

    public function cancel(Request $request, int $id): Response
    {
        Db::tx(static function () use ($request, $id): void {
            $draft = self::lockDraft($id);
            Write::run($request, 'purchase.cancel', $id, "Cancelled purchase {$draft['purchase_number']}", static fn (): int => Db::update('purchases', ['status' => 'cancelled'], ['id' => $id]));
        });
        return Response::json(self::one($id));
    }

    /** The row lock makes sure that a double click cannot add the stock twice. */
    private static function lockDraft(int $id): array
    {
        $purchase = Db::one('SELECT * FROM purchases WHERE id = ? FOR UPDATE', [$id]) ?? throw ApiException::notFound('This purchase no longer exists.');
        return match ($purchase['status']) {
            'draft' => $purchase,
            'received' => throw ApiException::conflict('This purchase was already received. Correct the stock with an adjustment instead.'),
            default => throw ApiException::conflict('This purchase was cancelled.'),
        };
    }

    /** @return array{array, list<array>} purchase columns and item rows */
    private static function input(Request $request): array
    {
        $input = $request->validate(self::RULES);
        if ($input['purchase_date'] > date('Y-m-d')) {
            throw ApiException::validation(['purchase_date' => 'The date of the bill cannot be in the future.']);
        }
        $vendor = Db::value('SELECT status FROM vendors WHERE id = ?', [$input['vendor_id']]);
        if ($vendor !== 'approved') {
            throw ApiException::validation(['vendor_id' => $vendor === null ? 'This vendor no longer exists.' : 'Approve this vendor before buying from them.']);
        }
        $ids = array_column($input['items'], 'product_id');
        $types = Db::pairs('SELECT id, type FROM products WHERE id IN (' . Db::in($ids) . ')', $ids);
        $errors = $rows = $seen = [];
        $total = 0;
        foreach ($input['items'] as $i => $item) {
            $problem = match (true) {
                !isset($types[$item['product_id']]) => 'This product no longer exists.',
                $types[$item['product_id']] === 'digital' => 'Digital products do not carry stock.',
                isset($seen[$item['product_id']]) => 'This product is listed twice. Change its quantity instead.',
                default => null,
            };
            if ($problem !== null) {
                $errors["items.$i.product_id"] = $problem;
            }
            $seen[$item['product_id']] = true;
            $cost = Money::paise($item['unit_cost']);
            $total += $cost * $item['qty'];
            $rows[] = ['product_id' => $item['product_id'], 'qty' => $item['qty'], 'unit_cost' => Money::decimal($cost)];
        }
        if ($total > self::MAX_TOTAL) {
            $errors['items'] = 'The total is too large.';
        }
        if ($errors !== []) {
            throw ApiException::validation($errors);
        }
        unset($input['items']);
        return [$input + ['total' => Money::decimal($total)], $rows];
    }

    private static function setItems(int $id, array $items): void
    {
        Db::delete('purchase_items', ['purchase_id' => $id]);
        Db::insertMany('purchase_items', array_map(static fn (array $item): array => ['purchase_id' => $id] + $item, $items));
    }

    private static function one(int $id): array
    {
        $row = Db::one('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE pu.id = ?', [$id]) ?? throw ApiException::notFound('This purchase no longer exists.');
        return self::shape($row) + ['items' => array_map(
            static fn (array $item): array => ['unit_cost' => Format::money($item['unit_cost'])] + $item,
            Db::all('SELECT i.product_id, p.name, p.sku, i.qty, i.unit_cost FROM purchase_items i JOIN products p ON p.id = i.product_id WHERE i.purchase_id = ? ORDER BY i.id', [$id]),
        )];
    }

    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'purchase_number' => $row['purchase_number'],
            'vendor' => ['id' => $row['vendor_id'], 'company' => $row['company']],
            'bill_number' => $row['bill_number'],
            'purchase_date' => $row['purchase_date'],
            'status' => $row['status'],
            'total' => Format::money($row['total']),
            'item_count' => $row['item_count'],
            'note' => $row['note'],
            'received_at' => Format::iso($row['received_at']),
            'created_at' => Format::iso($row['created_at']),
        ];
    }
}
