<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Settings;

require_once __DIR__ . '/admin_ops_fixtures.php';

/**
 * Every answer of the operations half is written as a constant typed with its interface in admin.ts or api.ts and
 * compiled with tsc, which reports missing, extra and wrongly typed fields. Lists must not be empty.
 */
final class Contract
{
    private const PAGED = 'T.PageMeta';
    private const PLAIN = 'Record<string, never>';

    private string $code = '';
    private int $count = 0;

    public function __construct(private readonly Browser $admin)
    {
    }

    public function get(string $path, string $type, ?string $meta = null): mixed
    {
        $isList = str_ends_with($type, '[]');
        $data = $this->add('GET', $path, null, $type, $meta ?? ($isList ? self::PAGED : self::PLAIN));
        check(!$isList || $data !== [], "$path has rows to compare");
        return $data;
    }

    public function write(string $method, string $path, array $body, string $type): mixed
    {
        return $this->add($method, $path, $body, $type, self::PLAIN);
    }

    private function add(string $method, string $path, ?array $body, string $type, string $meta): mixed
    {
        $answer = $this->admin->send($method, "/admin$path", $body);
        check($answer['status'] < 300, "$method $path: {$answer['status']} " . json_encode($answer['error']));
        $this->count++;
        $this->code .= "// $method $path\nexport const r{$this->count}: { data: $type; meta: $meta } = {$answer['response']->content()};\n";
        return $answer['data'];
    }

    public function compile(): void
    {
        $frontend = strtr(dirname(__DIR__, 2), '\\', '/') . '/frontend';
        $file = Config::storage('contract.ts');
        file_put_contents($file, "import type * as T from '$frontend/src/types/api';\nimport type * as A from '$frontend/src/types/admin';\n{$this->code}");
        exec('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler '
            . escapeshellarg($file) . ' 2>&1', $output, $exit);
        check($exit === 0, "tsc on {$this->count} answers:\n" . implode("\n", array_slice($output, 0, 30)));
    }
}

$admin = signIn('super_admin');
$contract = new Contract($admin);

test('every answer has exactly the shape of its TypeScript interface', static function () use ($contract): void {
    $now = date('Y-m-d H:i:s');
    $buyer = Db::insert('users', ['name' => 'Contract Buyer', 'email' => 'contract@ops.test', 'phone' => '9876543210', 'password_hash' => '!']);
    $category = Db::insert('categories', ['name' => 'Contract', 'slug' => 'contract']);
    $product = makeProduct(['category_id' => $category, 'image' => 'products/a.webp', 'price' => '100.00', 'mrp' => '120.00']);
    $vendor = Db::insert('vendors', ['company' => 'Contract Mill', 'contact_name' => 'P', 'email' => 'mill@ops.test', 'phone' => '9876543210', 'status' => 'approved']);
    $order = makeOrder($buyer, [[$product, '100.00', 2, '18', '9608', '60.00', '10.00']], ['payment_method' => 'cashfree', 'payment_status' => 'paid', 'invoice_number' => 'INV-CONTRACT'], '49.00');
    Db::insert('payments', ['order_id' => $order, 'gateway' => 'simulator', 'gateway_order_id' => 'CONTRACT', 'amount' => '239.00', 'status' => 'success', 'paid_at' => $now]);
    $done = makeOrder($buyer, [[$product, '100.00', 1, '18', '9608', '60.00', '0']], ['status' => 'delivered', 'payment_status' => 'paid', 'delivered_at' => $now]);
    $item = Db::value('SELECT id FROM order_items WHERE order_id = ?', [$done]);
    $return = Db::insert('return_requests', ['order_id' => $done, 'order_item_id' => $item, 'user_id' => $buyer, 'qty' => 1, 'reason' => 'Damaged']);
    $review = Db::insert('reviews', ['product_id' => $product, 'user_id' => $buyer, 'author_name' => 'Asha', 'rating' => 5]);
    $message = Db::insert('contact_messages', ['name' => 'V', 'email' => 'v@ops.test', 'subject' => 'Hello', 'message' => 'Hi']);
    Db::insert('newsletter_subscribers', ['email' => 'contract-list@ops.test', 'unsubscribe_token' => str_repeat('c', 40), 'source' => 'footer']);
    $quote = Db::insert('bulk_quotes', ['quote_number' => 'BQ-CON', 'institution_name' => 'School', 'institution_type' => 'School', 'contact_name' => 'Ravi', 'email' => 'q@ops.test', 'phone' => '9876543210', 'city' => 'Hisar', 'state' => 'Haryana', 'requirement' => 'Books']);
    Db::insertMany('search_queries', [['term' => 'found', 'hits' => 9, 'last_results' => 4, 'last_searched_at' => $now], ['term' => 'missing', 'hits' => 2, 'last_results' => 0, 'last_searched_at' => $now]]);

    foreach (['processing', 'packed'] as $status) {
        $contract->write('POST', "/orders/$order/status", ['status' => $status, 'message' => 'Next'], 'A.AdminOrderDetail');
    }
    $contract->write('POST', "/orders/$order/ship", ['courier' => 'Delhivery', 'tracking_number' => 'C1', 'tracking_url' => 'https://example.com/C1'], 'A.AdminOrderDetail');
    $contract->write('POST', "/orders/$order/refund", ['amount' => 9.5, 'reason' => 'Damaged', 'mode' => 'manual'], 'A.AdminOrderDetail');
    $contract->write('PATCH', "/orders/$order", ['admin_note' => 'Call first'], 'A.AdminOrderDetail');
    $contract->write('POST', '/orders/bulk-status', ['ids' => [$order], 'status' => 'processing'], '{ updated: number; skipped: { order_number: string; reason: string }[] }');
    $contract->get('/orders', 'A.AdminOrderRow[]', "T.PageMeta & { status_counts: Record<T.OrderStatus | 'all', number> }");
    $contract->get("/orders/$order", 'A.AdminOrderDetail');
    $contract->get("/orders/$order/invoice", 'T.InvoiceData');
    $contract->get('/returns', 'A.AdminReturnRow[]');
    $contract->write('POST', "/returns/$return", ['status' => 'approved'], 'A.AdminReturnRow');

    $contract->get('/customers', 'A.CustomerRow[]');
    $contract->get("/customers/$buyer", 'A.CustomerDetail');
    $contract->write('PATCH', "/customers/$buyer", ['admin_note' => 'Good'], 'A.CustomerDetail');
    $contract->get('/messages', 'A.ContactMessage[]');
    $contract->write('PATCH', "/messages/$message", ['status' => 'replied'], 'A.ContactMessage');
    $contract->get('/reviews', 'A.AdminReview[]');
    $contract->write('PATCH', "/reviews/$review", ['status' => 'approved'], 'A.AdminReview');
    $contract->get('/subscribers', 'A.Subscriber[]');

    $contract->write('POST', '/coupons', ['code' => 'CONTRACT', 'title' => 'C', 'type' => 'percent', 'value' => 10, 'category_id' => $category, 'usage_limit' => 5, 'ends_at' => '2099-01-01'], 'A.AdminCoupon');
    $contract->get('/coupons', 'A.AdminCoupon[]');
    $contract->write('POST', '/deals', ['product_id' => $product, 'deal_price' => 80, 'starts_at' => date('Y-m-d'), 'ends_at' => '2099-01-01', 'is_active' => true], 'A.AdminDeal');
    $contract->get('/deals', 'A.AdminDeal[]');
    $contract->write('POST', "/bulk-quotes/$quote/send", ['quoted_amount' => 100, 'quote_message' => 'Dear Ravi', 'quote_valid_until' => '2099-01-01', 'items' => [['product_id' => $product, 'description' => 'Set', 'qty' => 2, 'quoted_price' => 50]]], 'A.AdminQuote');
    $contract->write('PATCH', "/bulk-quotes/$quote", ['status' => 'accepted'], 'A.AdminQuote');
    $contract->get('/bulk-quotes', 'A.AdminQuote[]');
    $contract->get("/bulk-quotes/$quote", 'A.AdminQuote');

    $contract->write('POST', '/expenses', ['expense_date' => date('Y-m-d'), 'category' => 'Rent', 'amount' => 10.5, 'note' => 'x'], 'A.Expense');
    $contract->get('/expenses', 'A.Expense[]');
    $contract->write('POST', '/payouts', ['vendor_id' => $vendor, 'amount' => 5, 'paid_on' => date('Y-m-d')], 'A.VendorPayout');
    $contract->get('/payouts', 'A.VendorPayout[]');
    $payment = $contract->get('/payments', 'A.AdminPayment[]')[0]['id'];
    $contract->write('POST', "/payments/$payment/sync", [], 'A.AdminPayment');
    $contract->get('/refunds', 'A.AdminRefund[]');
    $contract->get('/reports/sales', 'A.SalesReport');
    $contract->get('/reports/tax', 'A.TaxReport');
    $contract->get('/reports/accounting', 'A.AccountingReport');
    $contract->get('/reports/search', 'A.SearchReport');

    $contract->write('POST', '/shipping/methods', ['code' => 'express', 'name' => 'Express', 'base_charge' => 99, 'base_weight_grams' => 1000, 'per_500g_charge' => 30, 'free_above' => null, 'eta_min_days' => 1, 'eta_max_days' => 2, 'is_active' => true], 'A.AdminShippingMethod');
    $contract->get('/shipping/methods', 'A.AdminShippingMethod[]');
    $contract->write('POST', '/shipping/pincodes', ['prefix' => '744', 'label' => 'Andaman', 'is_serviceable' => true, 'cod_available' => false, 'extra_charge' => 80, 'extra_days' => 5], 'A.PincodeRule');
    $contract->get('/shipping/pincodes', 'A.PincodeRule[]');
    $shipment = $contract->get('/shipments', 'A.AdminShipmentRow[]')[0]['id'];
    $contract->write('PATCH', "/shipments/$shipment", ['status' => 'out_for_delivery'], 'A.AdminShipmentRow');

    $contract->write('POST', '/cms/pages', ['title' => 'Contract page', 'body' => '<p>x</p>', 'is_active' => true], 'A.AdminPage');
    $contract->get('/cms/pages', 'A.AdminPage[]');
    $contract->write('POST', '/cms/posts', ['title' => 'Contract post', 'body' => '<p>x</p>', 'status' => 'published'], 'A.AdminBlogPost');
    $contract->get('/cms/posts', 'A.AdminBlogPost[]');
    $contract->write('POST', '/cms/faqs', ['topic' => 'T', 'question' => 'Q', 'answer' => 'A', 'is_active' => true], 'A.AdminFaq');
    $contract->get('/cms/faqs', 'A.AdminFaq[]');

    $settings = $contract->get('/settings', 'A.AdminSettings');
    $contract->write('PUT', '/settings', ['cod_fee' => $settings['cod_fee']], 'A.AdminSettings');
    $contract->write('POST', '/staff', ['name' => 'Contract Staff', 'email' => 'contract-staff@ops.test', 'role' => 'support'], 'A.StaffMember');
    $contract->get('/staff', 'A.StaffMember[]');
    $contract->compile();
});
