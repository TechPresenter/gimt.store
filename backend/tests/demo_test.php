<?php
declare(strict_types=1);

use Gimt\Console\DemoCleaner;
use Gimt\Core\Db;
use Gimt\Seed\Seeder;

require_once __DIR__ . '/admin_ops_fixtures.php';

/** The seeder fills an empty shop, and demo:clear takes the demo data out again without touching real data. */
foreach (['SEED_ADMIN_PASSWORD', 'SEED_CUSTOMER_PASSWORD'] as $key) {
    putenv("$key=" . bin2hex(random_bytes(12))); // never writes to backend/.env
}
ob_start();
Seeder::run(Db::instance());
ob_end_clean();
$count = static fn (string $table, string $where = '1'): int => Db::value("SELECT COUNT(*) FROM $table WHERE $where");

test('seeding twice adds nothing', static function () use ($count): void {
    $tables = ['products', 'orders', 'users', 'purchases', 'expenses', 'notifications', 'demo_rows'];
    $before = array_map($count, $tables);
    check(min($before) > 0, 'every table has rows: ' . implode(', ', $before));
    ob_start();
    Seeder::run(Db::instance());
    ob_end_clean();
    same($before, array_map($count, $tables));
});

test('demo:clear removes demo data and keeps what is real', static function () use ($count): void {
    [$sold, $bought, $unused] = Db::column("SELECT id FROM products WHERE type = 'physical' AND is_combo = 0 ORDER BY id LIMIT 3");
    $category = Db::value('SELECT category_id FROM products WHERE id = ?', [$sold]);
    $mine = makeProduct(['name' => 'Real book', 'category_id' => $category]);
    $customer = Db::insert('users', ['name' => 'Real customer', 'email' => 'real@shop.test', 'password_hash' => '!']);
    $order = makeOrder($customer, [[$sold, '100.00', 1, '0', null, '60.00', '0'], [$mine, '50.00', 2, '0', null, '30.00', '0']], ['placed_at' => date('Y-m-d H:i:s')]);
    [$usedVendor, $otherVendor] = Db::column('SELECT id FROM vendors ORDER BY id LIMIT 2');
    $purchase = Db::insert('purchases', ['purchase_number' => 'PO9999', 'vendor_id' => $usedVendor, 'purchase_date' => date('Y-m-d')]);
    Db::insert('purchase_items', ['purchase_id' => $purchase, 'product_id' => $bought, 'qty' => 5, 'unit_cost' => '60.00']);
    Db::insert('expenses', ['expense_date' => date('Y-m-d'), 'category' => 'Rent', 'note' => 'Real rent', 'amount' => '900.00']);
    Db::insert('contact_messages', ['name' => 'Real sender', 'email' => 'real@shop.test', 'subject' => 'Question', 'message' => 'Hello']);

    $promised = DemoCleaner::counts();
    $removed = DemoCleaner::run();
    same([$promised['orders'], $promised['expenses'], $promised['purchases']], [$removed['orders'], $removed['expenses'], $removed['purchases']]);

    same([1, 1, 1, 1], [$count('orders'), $count('expenses'), $count('purchases'), $count('contact_messages')], 'only the real rows are left');
    same([0, 0, 0, 0, 0, 0], array_map($count, ['vendor_payouts', 'bulk_quotes', 'newsletter_subscribers', 'notifications', 'search_queries', 'demo_rows']));
    same([$usedVendor], Db::column('SELECT id FROM vendors'), 'a vendor with a real purchase stays');
    same(['archived', 'archived', 'active'], array_map(static fn (int $id): ?string => Db::value('SELECT status FROM products WHERE id = ?', [$id]), [$sold, $bought, $mine]));
    same(3, $count('products'), 'demo products nobody bought are gone');
    same(0, $count('products', 'rating_is_demo = 1 OR is_demo = 1'));
    same(0, $count('users', 'is_demo = 1'));
    same(['customer', 'super_admin'], Db::column('SELECT DISTINCT role FROM users ORDER BY role'));
    same(0, $count('digital_files'));
    check($count('categories') > 50 && $count('pages') > 0 && $count('faqs') > 0, 'starter content stays');
    same(2, (int) Db::value('SELECT sold_count FROM products WHERE id = ?', [$mine]));

    $report = signIn('super_admin')->send('GET', '/admin/reports/accounting?from=' . date('Y-m-d', strtotime('-70 days')) . '&to=' . date('Y-m-d'))['data'];
    same([900, 200], [(int) $report['expenses_total'], (int) $report['net_sales_ex_tax']], 'the accounts show real money only');
    same([0, 0], [(int) $report['vendor_paid'], (int) $report['purchases_total']]);
});
