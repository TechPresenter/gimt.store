<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Support\Stock;

$stockOf = static fn (int $id): int => Db::value('SELECT stock_qty FROM products WHERE id = ?', [$id]);

test('reserve and release leave a trail', static function () use ($stockOf): void {
    [$a, $b] = [makeProduct(['stock_qty' => 5]), makeProduct(['stock_qty' => 8])];
    Stock::reserve([$b => 1, $a => 4], 77);
    same([1, 7], [$stockOf($a), $stockOf($b)]);
    Stock::release([$a => 4, $b => 1, 999999 => 2], 77);
    same([5, 8], [$stockOf($a), $stockOf($b)]);
    same(
        [['type' => 'sale', 'qty' => -4, 'balance_after' => 1, 'ref_id' => 77], ['type' => 'cancel', 'qty' => 4, 'balance_after' => 5, 'ref_id' => 77]],
        Db::all('SELECT type, qty, balance_after, ref_id FROM stock_movements WHERE product_id = ? ORDER BY id', [$a]),
    );
});

test('all lines or none', static function () use ($stockOf): void {
    [$a, $b] = [makeProduct(['stock_qty' => 5]), makeProduct(['stock_qty' => 1, 'name' => 'Rare book'])];
    same('Only 1 left of Rare book.', throws('out_of_stock', static fn () => Stock::reserve([$a => 2, $b => 2], 78))->getMessage());
    same([5, 1], [$stockOf($a), $stockOf($b)]);
    throws('out_of_stock', static fn () => Stock::reserve([999999 => 1], 78));
});

test('digital products are always available', static function () use ($stockOf): void {
    $id = makeProduct(['type' => 'digital', 'stock_qty' => 0]);
    Stock::reserve([$id => 1], 79);
    same([0, 0], [$stockOf($id), Db::value('SELECT COUNT(*) FROM stock_movements WHERE product_id = ?', [$id])]);
    throws('conflict', static fn () => Stock::adjust($id, 5, 'adjustment'));
});

test('adjust, set and low-stock alerts', static function () use ($stockOf): void {
    $id = makeProduct(['stock_qty' => 5, 'low_stock_threshold' => 3, 'sku' => 'LOW-1']);
    $alerts = static fn (): array => Db::column("SELECT title FROM notifications WHERE link = '/admin/inventory?q=LOW-1'");
    same(4, Stock::adjust($id, -1, 'damage', 'torn', 1));
    same([], $alerts());
    same(2, Stock::set($id, 2));
    same(1, Stock::adjust($id, -1, 'adjustment'));
    same(1, count($alerts()));
    same(0, Stock::adjust($id, -1, 'adjustment'));
    check(count($alerts()) === 1 && str_starts_with($alerts()[0], 'Out of stock'), 'the alert was not replaced');
    throws('conflict', static fn () => Stock::adjust($id, -1, 'adjustment'));
    throws('not_found', static fn () => Stock::adjust(999999, 1, 'adjustment'));
    $before = Db::value('SELECT updated_at FROM products WHERE id = ?', [$id]);
    sleep(1);
    Stock::adjust($id, 10, 'purchase', refType: 'purchase', refId: 3);
    same($before, Db::value('SELECT updated_at FROM products WHERE id = ?', [$id]), 'updated_at');
});
