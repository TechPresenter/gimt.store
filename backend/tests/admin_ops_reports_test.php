<?php
declare(strict_types=1);

use Gimt\Admin\Common\DateRange;
use Gimt\Admin\Dashboard\Dashboard;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Support\Money;
use Gimt\Support\Settings;

require_once __DIR__ . '/admin_ops_fixtures.php';

// All sales of this file are in March 2021, away from the other test files.
Settings::update(['seller' => ['state' => 'Haryana']]);
$admin = signIn('accounts');
$buyer = Db::insert('users', ['name' => 'Report buyer', 'email' => 'report-buyer@ops.test', 'password_hash' => '!']);
$parent = Db::insert('categories', ['name' => 'Report books', 'slug' => 'report-books']);
$child = Db::insert('categories', ['name' => 'Report school books', 'slug' => 'report-school-books', 'parent_id' => $parent]);
$book = makeProduct(['name' => 'Report book', 'category_id' => $child]);
$pen = makeProduct(['name' => '=Report pen']);
$gone = makeProduct(['name' => 'Deleted later']);
$bookLine = [$book, '299.00', 2, '0', '4901', '180.00', '33.33'];
$penLine = [$pen, '49.99', 3, '18', '9608', null, '5.55'];
$goneLine = [$gone, '10.01', 1, '12', null, '4.00', '0'];

$online = ['payment_method' => 'cashfree', 'payment_status' => 'paid'];
makeOrder($buyer, [$bookLine, $penLine], $online + ['placed_at' => '2021-03-01 00:00:00', 'ship_state' => ' haryana ', 'gstin' => '06ABCDE1234F1Z5'], '49.00');
makeOrder($buyer, [$penLine, $goneLine], ['placed_at' => '2021-03-31 23:59:59', 'ship_state' => 'Punjab', 'cod_fee' => '20.00'], '29.00');
makeOrder($buyer, [$bookLine, $penLine, $goneLine], ['payment_status' => 'partially_refunded', 'refunded_total' => '100.01', 'placed_at' => '2021-03-10 12:00:00'] + $online, '49.00');
makeOrder($buyer, [$bookLine], ['payment_status' => 'refunded', 'status' => 'cancelled', 'refunded_total' => '564.67', 'placed_at' => '2021-03-11 12:00:00'] + $online);
// Not sales: cancelled cash order, failed payment, unpaid online order, day before, day after.
makeOrder($buyer, [$bookLine], ['status' => 'cancelled', 'placed_at' => '2021-03-12 12:00:00']);
makeOrder($buyer, [$bookLine], ['payment_status' => 'failed', 'placed_at' => '2021-03-12 12:00:00'] + $online);
makeOrder($buyer, [$bookLine], ['payment_status' => 'unpaid', 'status' => 'pending_payment', 'placed_at' => null, 'created_at' => '2021-03-12 12:00:00'] + $online);
makeOrder($buyer, [$bookLine], $online + ['placed_at' => '2021-02-28 23:59:59']);
makeOrder($buyer, [$bookLine], $online + ['placed_at' => '2021-04-01 00:00:00']);
Db::exec("UPDATE orders SET grand_total = grand_total + cod_fee WHERE user_id = ?", [$buyer]);
Db::delete('products', ['id' => $gone]);

$march = 'from=2021-03-01&to=2021-03-31';
$sales = $admin->send('GET', "/admin/reports/sales?$march")['data'];
$summary = $sales['summary'];
$paise = array_map(Money::paise(...), $summary);

test('only real sales of the period count, first and last second included', static function () use ($summary): void {
    // 17 pieces were ordered; the 2 of the cancelled and refunded order are not sold.
    same([4, 15], [$summary['orders'], $summary['units']]);
    same([664.68, 147], [$summary['refunds'], $summary['shipping']]);
});

test('the parts of the sales report add up to the paisa', static function () use ($sales, $paise): void {
    same($paise['net_sales'], $paise['gross_sales'] - $paise['discounts'] + $paise['shipping'] - $paise['refunds'], 'summary');
    foreach (['by_day', 'by_payment', 'by_state'] as $part) {
        same($paise['net_sales'], sumPaise($sales[$part], 'revenue'), $part);
        same(4, array_sum(array_column($sales[$part], 'orders')), "$part orders");
    }
    same(31, count($sales['by_day']));
    same(15, array_sum(array_column($sales['by_day'], 'units')));
    same(sumPaise($sales['by_category'], 'revenue'), sumPaise($sales['by_product'], 'revenue'), 'goods');
    same(['Deleted products', 'Report books', 'Test category'], [...array_intersect(['Deleted products', 'Report books', 'Test category'], array_column($sales['by_category'], 'name'))]);
});

test('sales, GST and accounting agree with each other', static function () use ($admin, $march, $sales, $paise): void {
    $tax = $admin->send('GET', "/admin/reports/tax?$march")['data'];
    same($paise['tax'], Money::paise($tax['total_tax']), 'tax');
    same($paise['tax'], sumPaise($tax['rows'], 'cgst', 'sgst', 'igst'), 'tax rows');
    same(Money::paise($tax['total_taxable']), sumPaise($tax['rows'], 'taxable'), 'taxable rows');
    same(sumPaise($sales['by_category'], 'revenue'), sumPaise($tax['rows'], 'total'), 'goods');
    foreach ($tax['rows'] as $row) {
        same(Money::paise($row['total']), sumPaise([$row], 'taxable', 'cgst', 'sgst', 'igst'), "rate {$row['gst_rate']}");
    }
    same([[0, '4901'], [12, null], [18, '9608']], array_map(static fn (array $row): array => [(int) $row['gst_rate'], $row['hsn_code']], $tax['rows']));
    check($tax['rows'][2]['igst'] > 0 && $tax['rows'][2]['cgst'] > 0, 'Punjab pays IGST, Haryana CGST and SGST');

    $books = $admin->send('GET', "/admin/reports/accounting?$march")['data'];
    same(Money::paise($tax['total_taxable']), Money::paise($books['net_sales_ex_tax']), 'sales without tax');
    same($paise['net_sales'], sumPaise([$books], 'net_sales_ex_tax', 'shipping_income') + $paise['tax'], 'net sales');
    // Two orders keep 2 books at 180, two carry one deleted product at 4; the cancelled order costs nothing.
    same([728, 9], [(int) $books['cost_of_goods'], $books['units_without_cost']]);
    same(Money::paise($books['gross_profit']), sumPaise([$books], 'net_sales_ex_tax', 'shipping_income') - 72_800);
    $profit = array_column($sales['by_product'], 'profit', 'name');
    same(null, $profit['=Report pen'], 'unknown cost, unknown profit');
    check($profit['Report book'] > 0, 'known cost, known profit');
});

test('the dashboard shows the same revenue and orders', static function () use ($sales, $summary): void {
    $dashboard = (new Dashboard(DateRange::fromRequest(new Request('GET', '/', ['from' => '2021-03-01', 'to' => '2021-03-31']))))->toArray(true);
    same([$summary['orders'], (float) $summary['net_sales']], [$dashboard['orders']['value'], (float) $dashboard['revenue']['value']]);
    $report = array_column($sales['by_category'], 'revenue', 'name');
    foreach ($dashboard['top_categories'] as $category) {
        $expected = Money::paise($report[$category['name'] === 'Others' ? 'Deleted products' : $category['name']]);
        check(abs($expected - Money::paise($category['revenue'])) <= 1, "category {$category['name']}");
    }
});

test('expenses, purchases and payouts reach the accounts', static function () use ($admin, $march): void {
    $vendor = Db::insert('vendors', ['company' => 'Paper Mill', 'contact_name' => 'P', 'email' => 'p@ops.test', 'phone' => '9876543210', 'status' => 'approved']);
    $purchase = ['vendor_id' => $vendor, 'status' => 'received', 'total' => '500.50'];
    $old = Db::insert('purchases', $purchase + ['purchase_number' => 'OPS-PO1', 'purchase_date' => '2021-02-10']);
    Db::insert('purchases', $purchase + ['purchase_number' => 'OPS-PO2', 'purchase_date' => '2021-03-31']);
    Db::insert('purchases', ['status' => 'draft'] + $purchase + ['purchase_number' => 'OPS-PO3', 'purchase_date' => '2021-03-15']);
    $payout = ['vendor_id' => $vendor, 'purchase_id' => $old, 'amount' => 300, 'paid_on' => '2021-03-05'];
    same([201, 'OPS-PO1', 'Bank transfer'], (static fn (array $a): array => [$a['status'], $a['data']['purchase_number'], $a['data']['method']])($admin->send('POST', '/admin/payouts', $payout)));
    same(['amount'], array_keys($admin->send('POST', '/admin/payouts', ['amount' => 200.51] + $payout)['error']['fields']), 'more than the bill');
    same(['paid_on'], array_keys($admin->send('POST', '/admin/payouts', ['paid_on' => date('Y-m-d', time() + 86400)] + $payout)['error']['fields']));
    foreach ([['Rent', 100.1], ['Rent', 50.2], ['Software', 20]] as [$category, $amount]) {
        same(201, $admin->send('POST', '/admin/expenses', ['expense_date' => '2021-03-20', 'category' => $category, 'amount' => $amount])['status']);
    }
    $books = $admin->send('GET', "/admin/reports/accounting?$march")['data'];
    same([['category' => 'Rent', 'amount' => 150.3], ['category' => 'Software', 'amount' => 20]], $books['expenses']);
    same([170.3, 500.5, 300, 701], [$books['expenses_total'], $books['purchases_total'], $books['vendor_paid'], $books['vendor_due']]);
    same(Money::paise($books['net_profit']), Money::paise($books['gross_profit']) - 17_030);
});

test('CSV files carry the same numbers', static function () use ($admin, $march, $summary): void {
    $orders = csvRows($admin, "/admin/reports/sales?$march&format=csv");
    same([4, Money::paise($summary['net_sales'])], [count($orders), sumPaise($orders, 'Net sales')]);
    $products = csvRows($admin, "/admin/reports/sales?$march&format=csv&section=by_product");
    check(in_array("'=Report pen", array_column($products, 'Name'), true), 'names cannot start a formula');
    $tax = csvRows($admin, "/admin/reports/tax?$march&format=csv");
    $total = array_pop($tax);
    same(['Total', sumPaise($tax, 'Taxable value'), Money::paise($summary['tax'])], [$total['GST rate %'], Money::paise($total['Taxable value']), sumPaise([$total], 'CGST', 'SGST', 'IGST')]);
    $books = array_column(csvRows($admin, "/admin/reports/accounting?$march&format=csv"), 'Amount', 'Item');
    same(['-728.00', '9'], [$books['Cost of goods sold'], $books['Units sold without a cost price']]);
    Db::insertMany('search_queries', [['term' => 'polity', 'hits' => 9, 'last_results' => 4, 'last_searched_at' => '2021-03-04 10:00:00'], ['term' => 'xyz', 'hits' => 2, 'last_results' => 0, 'last_searched_at' => '2021-03-05 10:00:00']]);
    same([['Search term' => 'polity', 'Searches' => '9', 'Results' => '4'], ['Search term' => 'xyz', 'Searches' => '2', 'Results' => '0']], csvRows($admin, "/admin/reports/search?$march&format=csv"));
    same([['term' => 'xyz', 'hits' => 2]], $admin->send('GET', "/admin/reports/search?$march")['data']['no_result_terms']);
});

test('a period without sales is all zeros', static function () use ($admin): void {
    $empty = $admin->send('GET', '/admin/reports/sales?from=2019-01-01&to=2019-01-02')['data'];
    same([0, 0, 0, 2, []], [$empty['summary']['orders'], $empty['summary']['net_sales'], $empty['summary']['average_order'], count($empty['by_day']), $empty['by_state']]);
    same(['rows' => [], 'total_taxable' => 0, 'total_tax' => 0, 'refunded_later' => 0], $admin->send('GET', '/admin/reports/tax?from=2019-01-01&to=2019-01-02')['data']);
    same(0, $admin->send('GET', '/admin/reports/accounting?from=2019-01-01&to=2019-01-02')['data']['net_profit']);
    same(200, $admin->send('GET', '/admin/reports/sales?from=2019-01-01&to=2019-01-02&format=csv&section=by_state')['status']);
});
