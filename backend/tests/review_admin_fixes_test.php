<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Support\Auth;

require_once __DIR__ . '/admin_ops_fixtures.php';
require_once __DIR__ . '/admin_catalog_fixtures.php';

/** Cases found in the second review of the admin panel: mostly two people working on the same record. */
$admin = signIn('super_admin');
$colleague = signIn('manager');
$buyerId = userOf(signIn('customer', Auth::STORE));
$fields = static fn (array $answer): array => array_keys($answer['error']['fields'] ?? []);

test('a return is refunded once, whoever is faster', static function () use ($admin, $colleague, $buyerId): void {
    $order = makeOrder($buyerId, [[makeProduct(), '700.00', 3, '18', '9608', null, '0']], ['payment_method' => 'cashfree', 'payment_status' => 'paid', 'status' => 'delivered', 'delivered_at' => date('Y-m-d H:i:s')]);
    Db::insert('payments', ['order_id' => $order, 'gateway' => 'simulator', 'gateway_order_id' => "RET-$order", 'amount' => '2100.00', 'status' => 'success']);
    $return = Db::insert('return_requests', ['order_id' => $order, 'order_item_id' => Db::value('SELECT id FROM order_items WHERE order_id = ?', [$order]), 'user_id' => $buyerId, 'qty' => 1, 'reason' => 'Damaged', 'status' => 'approved']);
    $refund = static fn (Browser $who, int $amount = 700): array => $who->send('POST', "/admin/orders/$order/refund", ['amount' => $amount, 'mode' => 'manual', 'reason' => 'Return: Damaged', 'return_id' => $return]);
    $state = static fn (): array => [Db::value('SELECT status FROM return_requests WHERE id = ?', [$return]), Db::value('SELECT COUNT(*) FROM refunds WHERE order_id = ?', [$order])];

    same([409, ['approved', 0]], [$refund($admin)['status'], $state()], 'the parcel is not back yet');
    Db::update('return_requests', ['status' => 'received'], ['id' => $return]);
    same([422, ['received', 0]], [$refund($admin, 9000)['status'], $state()], 'too much money leaves the return open');
    same([403, ['received', 0]], [$refund(signIn('accounts'))['status'], $state()], 'completing a return needs the orders permission');
    same([200, ['refunded', 1]], [$refund($admin)['status'], $state()]);
    $second = $refund($colleague);
    same([409, 'A colleague has already refunded this return.', ['refunded', 1]], [$second['status'], $second['error']['message'], $state()]);
    same(700.0, (float) Db::value('SELECT refunded_total FROM orders WHERE id = ?', [$order]));
    same(1, Db::value("SELECT COUNT(*) FROM order_events WHERE order_id = ? AND status = 'return_refunded'", [$order]));
    same(404, $admin->send('POST', '/admin/orders/' . makeOrder($buyerId, [[makeProduct(), '700.00', 1, '18', '9608', null, '0']]) . '/refund', ['amount' => 1, 'mode' => 'manual', 'reason' => 'x', 'return_id' => $return])['status'], 'a return of another order');
});

test('a PUT changes only the fields it names, so nobody undoes the work of a colleague', static function () use ($admin): void {
    $send = static function (string $method, string $path, array $body) use ($admin): array {
        $answer = $admin->send($method, "/admin$path", $body);
        return $answer['status'] < 300 ? $answer['data'] : throw new RuntimeException("$method $path: " . json_encode($answer['error']));
    };
    $product = makeProduct();
    foreach ([
        ['/products', null, ['price' => 90], ['name' => 'New name']],
        ['/vendors', ['company' => 'Two', 'contact_name' => 'A', 'email' => 'two@example.com', 'phone' => '9876543210', 'status' => 'approved'], ['phone' => '9876543211'], ['admin_note' => 'Calls back']],
        ['/coupons', ['code' => 'TWOEDIT', 'title' => 'T', 'type' => 'percent', 'value' => 10, 'usage_limit' => 5, 'ends_at' => '2099-01-01', 'is_active' => true], ['usage_limit' => 7], ['is_active' => false]],
        ['/deals', ['product_id' => $product, 'deal_price' => 80, 'starts_at' => '2099-01-01', 'ends_at' => '2099-01-02', 'is_active' => true], ['deal_price' => 70], ['title' => 'Soon']],
        ['/shipping/methods', ['code' => 'two', 'name' => 'Two', 'base_charge' => 50, 'base_weight_grams' => 500, 'per_500g_charge' => 5, 'eta_min_days' => 1, 'eta_max_days' => 2, 'is_active' => true], ['base_charge' => 60], ['name' => 'Two days']],
        ['/shipping/pincodes', ['prefix' => '7999', 'is_serviceable' => true, 'cod_available' => true, 'extra_charge' => 10], ['extra_charge' => 20], ['label' => 'Far']],
        ['/categories', ['name' => 'Two editors', 'tagline' => 'T'], ['is_active' => false], ['sort_order' => 90]],
        ['/collections', ['name' => 'Two editors', 'mode' => 'rule', 'rules' => ['max_price' => 99]], ['tagline' => 'T'], ['show_in_menu' => false]],
        ['/brands', ['name' => 'Two editors', 'kind' => 'brand'], ['website' => 'https://example.com'], ['is_active' => false]],
        ['/authors', ['name' => 'Two editors'], ['bio' => 'Writes'], ['is_active' => false]],
        ['/terms', ['name' => 'Two editors', 'type' => 'exam'], ['tagline' => 'T'], ['sort_order' => 8]],
        ['/cms/faqs', ['topic' => 'T', 'question' => 'Q', 'answer' => '<p>A</p>', 'is_active' => true], ['answer' => '<p>B</p>'], ['sort_order' => 4]],
        ['/cms/posts', ['title' => 'Two editors', 'body' => '<p>A</p>', 'status' => 'draft', 'topic' => 'T'], ['topic' => 'U'], ['excerpt' => 'E']],
    ] as [$path, $new, $first, $second]) {
        $before = $new === null ? $admin->send('GET', "/admin/products/$product")['data'] : $send('POST', $path, $new);
        $send('PUT', "$path/{$before['id']}", $first);
        $after = $send('PUT', "$path/{$before['id']}", $second);
        $both = $first + $second;
        same($both, array_replace($both, array_intersect_key($after, $both)), $path);
        $changed = $both + ['updated_at' => 1, 'discount_percent' => 1];
        same(array_diff_key($before, $changed), array_diff_key($after, $changed), "$path: nothing else moved");
    }
});

test('a payout recorded by mistake can be deleted, and its note can be searched', static function () use ($admin): void {
    $vendor = Db::insert('vendors', ['company' => 'Typo Traders', 'contact_name' => 'A', 'email' => 'typo@example.com', 'phone' => '9876543210', 'status' => 'approved']);
    $payout = $admin->send('POST', '/admin/payouts', ['vendor_id' => $vendor, 'amount' => 80000, 'paid_on' => date('Y-m-d'), 'note' => 'Counter cash'])['data'];
    same([$payout['id']], array_column($admin->send('GET', '/admin/payouts?q=counter')['data'], 'id'));
    $balance = static fn (): float => (float) $admin->send('GET', "/admin/vendors/$vendor")['data']['balance_due'];
    same(-80000.0, $balance());
    same(403, signIn('orders')->send('DELETE', "/admin/payouts/{$payout['id']}")['status']);
    same([200, 404], [$admin->send('DELETE', "/admin/payouts/{$payout['id']}")['status'], $admin->send('DELETE', "/admin/payouts/{$payout['id']}")['status']]);
    same(0.0, $balance());
    same("Deleted the payout of ₹80,000 to Typo Traders on {$payout['paid_on']}", Db::value("SELECT summary FROM audit_logs WHERE action = 'payout.delete'"));
});

test('bills and expenses are not dated in the future', static function () use ($admin, $fields): void {
    $tomorrow = date('Y-m-d', strtotime('tomorrow'));
    same(['expense_date'], $fields($admin->send('POST', '/admin/expenses', ['expense_date' => $tomorrow, 'category' => 'Rent', 'amount' => 5])));
    same(['purchase_date'], $fields($admin->send('POST', '/admin/purchases', ['vendor_id' => 1, 'purchase_date' => $tomorrow, 'items' => [['product_id' => makeProduct(), 'qty' => 1, 'unit_cost' => 1]]])));
});

test('reports say how much was refunded after the period and how many products were sold', static function () use ($admin, $buyerId): void {
    $order = makeOrder($buyerId, [[makeProduct(), '500.00', 1, '18', '9608', null, '0'], [makeProduct(), '100.00', 1, '18', '9608', null, '0']], ['payment_method' => 'cashfree', 'payment_status' => 'paid', 'placed_at' => '2020-11-20 10:00:00', 'refunded_total' => '150.00']);
    foreach ([['50.00', 'success', '2020-11-30 23:59:59'], ['100.00', 'success', '2020-12-01 00:00:00'], ['70.00', 'failed', '2020-12-02 00:00:00']] as $i => [$amount, $status, $at]) {
        Db::insert('refunds', ['order_id' => $order, 'refund_ref' => "LATE-$i", 'amount' => $amount, 'status' => $status, 'created_at' => $at]);
    }
    $report = static fn (string $name, string $to): array => $admin->send('GET', "/admin/reports/$name?from=2020-11-01&to=$to")['data'];
    foreach (['sales', 'tax', 'accounting'] as $name) {
        same([100, 0], [$report($name, '2020-11-30')['refunded_later'], $report($name, '2020-12-31')['refunded_later']], $name);
    }
    same(2, $report('sales', '2020-11-30')['product_count']);
});

test('the import refuses what the product form refuses', static function () use ($admin): void {
    $category = Db::value('SELECT category_id FROM products WHERE id = ?', [makeProduct()]);
    $slug = Db::value('SELECT slug FROM categories WHERE id = ?', [$category]);
    $import = static function (array $row) use ($admin, $slug): array {
        $row += ['sku' => 'FIX-1', 'name' => 'Imported', 'category' => $slug, 'mrp' => '100', 'price' => '90', 'weight_grams' => '200'];
        $csv = implode(',', array_keys($row)) . "
" . implode(',', $row) . "
";
        return Shop::upload($admin, '/admin/products/import', 'p.csv', $csv)['data'];
    };
    $message = static fn (array $result): ?string => $result['errors'][0]['message'] ?? null;
    same('weight_grams: Enter the weight with packing in grams. Delivery charges depend on it.', $message($import(['weight_grams' => ''])));
    same('status: Write active or draft or archived.', $message($import(['status' => 'live'])));
    same('is_book: This row has book details (pages). Write 1 here, or leave those cells empty.', $message($import(['is_book' => '0', 'pages' => '96'])));
    same([1, 0], [$import(['type' => 'Physical', 'status' => 'Active', 'authors' => 'A. Writer'])['created'], Db::value("SELECT COUNT(*) FROM products WHERE sku = 'FIX-1' AND (is_book = 0 OR status <> 'active')")]);
    same('A. Writer', Db::value("SELECT a.name FROM authors a JOIN product_authors pa ON pa.author_id = a.id JOIN products p ON p.id = pa.product_id WHERE p.sku = 'FIX-1'"));

    $old = makeProduct(['sku' => 'FIX-2', 'weight_grams' => 0]);
    same(1, $import(['sku' => 'FIX-2', 'weight_grams' => '', 'publication_year' => '2020'])['updated'], 'an old product without weight can still get a new price');
    same([1, 2020], array_values(Db::one('SELECT p.is_book, b.publication_year FROM products p JOIN product_books b ON b.product_id = p.id WHERE p.id = ?', [$old])));
});
