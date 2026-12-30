<?php
declare(strict_types=1);

use Gimt\Admin\Common\DateRange;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Support\Notifier;

require_once __DIR__ . '/admin_catalog_fixtures.php';

$range = static fn (string $from, string $to): DateRange => DateRange::fromRequest(new Request('GET', '/', ['from' => $from, 'to' => $to]));

test('date ranges are inclusive and the previous period touches them', static function () use ($range): void {
    $week = $range('2026-12-08', '2026-12-14');
    same(7, $week->days());
    same(['from' => '2026-12-01', 'to' => '2026-12-07'], $week->previous()->toArray());
    same(['2026-12-08', '2026-12-15'], $week->bounds());
    same(['from' => '2026-12-08', 'to' => '2026-12-14'], $range('2026-12-14', '2026-12-08')->toArray(), 'reversed dates');
    $default = DateRange::fromRequest(new Request('GET', '/'));
    same([30, date('Y-m-d')], [$default->days(), $default->to->format('Y-m-d')]);
});

test('chart buckets cover every day exactly once', static function () use ($range): void {
    foreach ([['2026-12-01', '2026-12-31', 31], ['2026-11-30', '2026-12-31', 5], ['2026-01-15', '2026-12-10', 12], ['2028-02-29', '2028-02-29', 1]] as [$from, $to, $count]) {
        $buckets = $range($from, $to)->buckets();
        same($count, count($buckets), "$from to $to");
        same([$from, $to], [$buckets[0]['date'], end($buckets)['to']]);
        for ($i = 1; $i < $count; $i++) {
            same((new DateTimeImmutable($buckets[$i - 1]['to']))->modify('+1 day')->format('Y-m-d'), $buckets[$i]['date'], 'gap');
        }
    }
    same('Dec 20', $range('2026-12-20', '2026-12-20')->buckets()[0]['label']);
});

$books = Shop::category('books-textbooks', null, 'Books & Textbooks');
$school = Shop::category('school-books', $books);
$exam = Shop::category('competitive-exam-books', $books, 'Competitive Exam Books');
$maths = makeProduct(['name' => 'Maths 10', 'category_id' => $school, 'stock_qty' => 50, 'created_at' => '2026-03-10 09:00:00']);
$polity = makeProduct(['name' => 'Indian Polity', 'category_id' => $exam, 'stock_qty' => 2, 'created_at' => '2020-01-01 00:00:00']);
$pens = makeProduct(['name' => 'Pens', 'category_id' => Shop::category('pens', Shop::category('stationery')), 'stock_qty' => 0, 'created_at' => '2020-01-01 00:00:00']);
makeProduct(['name' => 'E-book', 'category_id' => $exam, 'type' => 'digital', 'created_at' => '2020-01-01 00:00:00']);
makeProduct(['name' => 'Gone', 'category_id' => $school, 'status' => 'archived', 'created_at' => '2020-01-01 00:00:00']);
Db::insert('product_terms', ['product_id' => $polity, 'term_id' => Db::insert('terms', ['type' => 'exam', 'name' => 'UPSC', 'slug' => 'upsc'])]);

$paid = ['payment_method' => 'cashfree', 'payment_status' => 'paid'];
// In range 8–14 March: 100 + 200.50 + (300 - 60) + (500 + 40 delivery) = 1080.50 from 4 orders.
Shop::order([[$maths, '100.00', 1]], '2026-03-08 00:00:00');
Shop::order([[$polity, '200.50', 2]], '2026-03-14 23:59:59', $paid);
Shop::order([[$polity, '300.00', 1]], '2026-03-10 12:00:00', ['payment_method' => 'cashfree', 'payment_status' => 'partially_refunded', 'refunded_total' => '60.00']);
Shop::order([[$pens, '400.00', 4], [null, '100.00', 1]], '2026-03-10 13:00:00', shipping: '40.00');
// Refunded in full: still an order, no revenue.
Shop::order([[$maths, '999.00', 9]], '2026-03-11 12:00:00', ['payment_method' => 'cashfree', 'payment_status' => 'refunded', 'refunded_total' => '999.00', 'status' => 'cancelled']);
// Never counted.
Shop::order([[$maths, '7000.00', 1]], '2026-03-10 12:00:00', ['status' => 'cancelled']);
Shop::order([[$maths, '8000.00', 1]], '2026-03-10 12:00:00', ['payment_method' => 'cashfree', 'payment_status' => 'unpaid', 'status' => 'pending_payment']);
Shop::order([[$maths, '8000.00', 1]], '2026-03-10 12:00:00', ['payment_method' => 'cashfree', 'payment_status' => 'failed', 'status' => 'cancelled']);
// Previous period 1–7 March, and just outside both.
Shop::order([[$maths, '540.25', 1]], '2026-03-07 23:59:59');
Shop::order([[$maths, '1.00', 1]], '2026-02-28 23:59:59');
Shop::order([[$maths, '1.00', 1]], '2026-03-15 00:00:00');
Shop::customer('2026-03-08 00:00:00');
Shop::customer('2026-03-14 23:59:59');
Shop::customer('2026-03-01 00:00:00');

$data = Shop::staff()->send('GET', '/admin/dashboard?from=2026-03-08&to=2026-03-14')['data'];

test('orders and revenue follow the definition of a sale', static function () use ($data): void {
    same(['from' => '2026-03-08', 'to' => '2026-03-14'], $data['range']);
    same([5, 1, 400], [$data['orders']['value'], $data['orders']['previous'], (int) $data['orders']['change_percent']]);
    same([1080.5, 540.25, 100], [$data['revenue']['value'], $data['revenue']['previous'], (int) $data['revenue']['change_percent']]);
});

test('sales buckets have no gaps and add up to the tiles', static function () use ($data): void {
    same(['2026-03-08', '2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14'], array_column($data['sales'], 'date'));
    same([1, 0, 2, 1, 0, 0, 1], array_column($data['sales'], 'orders'));
    same([100, 0, 780, 0, 0, 0, 200.5], array_column($data['sales'], 'revenue'));
    same($data['revenue']['spark'], array_column($data['sales'], 'revenue'));
});

test('customers and products show the total and compare additions', static function () use ($data): void {
    same(Db::value("SELECT COUNT(*) FROM users WHERE role = 'customer'"), $data['customers']['value']);
    same([1, [1, 0, 0, 0, 0, 0, 1]], [$data['customers']['previous'], $data['customers']['spark']]);
    same([4, 0, null], [$data['products']['value'], $data['products']['previous'], $data['products']['change_percent']]);
});

test('categories roll up to the parent, competitive exam books stay separate, percentages add up', static function () use ($data): void {
    same(['Competitive Exam Books', 'Stationery', 'Books & Textbooks', 'Others'], array_column($data['top_categories'], 'name'));
    same([440.5, 400, 100, 100], array_column($data['top_categories'], 'revenue'));
    same(1000, (int) round(array_sum(array_column($data['top_categories'], 'percent')) * 10));
});

test('more than six categories are folded into Others', static function (): void {
    foreach (range(1, 8) as $i) {
        Shop::order([[makeProduct(['category_id' => Shop::category("many-$i", Shop::category("many-parent-$i"))]), "$i.33", 1]], '2025-05-05 10:00:00');
    }
    $slices = Shop::staff()->send('GET', '/admin/dashboard?from=2025-05-05&to=2025-05-05')['data']['top_categories'];
    same([7, 'Others', 3.66], [count($slices), $slices[6]['name'], $slices[6]['revenue']]);
    same(1000, (int) round(array_sum(array_column($slices, 'percent')) * 10));
});

test('best sellers count units and net revenue in the range', static function () use ($data, $maths, $pens, $polity): void {
    same([$pens, $polity, $maths], array_column($data['best_sellers'], 'id'));
    same([4, 3, 1], array_column($data['best_sellers'], 'sold'));
    same([400, 440.5, 100], array_column($data['best_sellers'], 'revenue'));
    same(['Books & Textbooks', 'UPSC'], [$data['best_sellers'][1]['category'], $data['best_sellers'][1]['term']]);
});

test('inventory groups are exclusive', static function () use ($data): void {
    same(['in_stock' => 1, 'low_stock' => 1, 'out_of_stock' => 1, 'digital' => 1, 'total' => 4], $data['inventory']);
});

test('roles without order access get no customer details on the dashboard, in search or in the bell', static function (): void {
    Notifier::add('order', 'New order CAT1', '₹100', '/admin/orders/1');
    Notifier::add('low_stock', 'Low stock: Maths', 'Only 2 left.', '/admin/inventory?q=x');
    $catalog = Shop::staff('catalog');
    same([], $catalog->send('GET', '/admin/dashboard')['data']['recent_orders']);
    same(6, count(Shop::staff()->send('GET', '/admin/dashboard')['data']['recent_orders']));
    $found = $catalog->send('GET', '/admin/search?q=buyer')['data'];
    same([[], []], [$found['orders'], $found['customers']]);
    same(['low_stock'], array_column($catalog->send('GET', '/admin/notifications')['data'], 'type'));
    $counts = $catalog->send('GET', '/admin/me')['data']['counts'];
    same([0, 1], [$counts['orders_to_process'], $counts['unread_notifications']]);

    $catalog->send('POST', '/admin/notifications/read', []);
    same(1, Shop::staff()->send('GET', '/admin/me')['data']['counts']['unread_notifications'], 'the order notification stays unread');
});

test('search finds orders by number, products by ISBN with hyphens, customers by phone', static function () use ($polity): void {
    Db::insert('product_books', ['product_id' => $polity, 'isbn13' => '9780306406157']);
    $admin = Shop::staff();
    $number = Db::value('SELECT order_number FROM orders ORDER BY id LIMIT 1');
    same($number, $admin->send('GET', '/admin/search?q=%23' . $number)['data']['orders'][0]['order_number']);
    same([$polity], array_column($admin->send('GET', '/admin/search?q=978-0-306-40615-7')['data']['products'], 'id'));
    same([], $admin->send('GET', '/admin/search?q=%25')['data']['products'], 'a percent sign is not a wildcard');
    same(5, count($admin->send('GET', '/admin/search?q=98765')['data']['customers']));
    same(5, count($admin->send('GET', '/admin/search?q=%2B91+98765+43210')['data']['customers']), 'as the panel shows it');
});
