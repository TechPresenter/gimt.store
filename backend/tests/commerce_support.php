<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Store\Payments\GatewayException;
use Gimt\Store\Payments\PaymentGateway;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\Auth;
use Gimt\Support\CategoryTree;
use Gimt\Support\Settings;

/** Shared fixtures of the commerce_*_test.php files. */
final class FakeGateway implements PaymentGateway
{
    /** @var array<string, array> gateway order id => what createOrder() received */
    public array $orders = [];
    /** @var array<string, array> gateway order id => status() answer */
    public array $states = [];
    /** @var array<string, string> refund ref => state */
    public array $refunds = [];
    public bool $down = false;
    public string $refundState = 'success';

    public function createOrder(array $order): string
    {
        $this->reach();
        $this->orders[$order['id']] = $order;
        return "session-{$order['id']}";
    }

    public function status(string $id): array
    {
        $this->reach();
        return $this->states[$id] ?? ['state' => 'open', 'payment' => null];
    }

    public function refund(string $id, string $refundRef, int $amount, string $note): array
    {
        $this->reach();
        $this->refunds[$refundRef] = $this->refundState;
        return ['id' => "cf-$refundRef", 'status' => $this->refundState];
    }

    public function refundStatus(string $id, string $refundRef): ?array
    {
        $this->reach();
        return isset($this->refunds[$refundRef]) ? ['id' => "cf-$refundRef", 'status' => $this->refunds[$refundRef]] : null;
    }

    public function isSigned(string $rawBody, string $timestamp, string $signature): bool
    {
        return (new Gimt\Store\Payments\CashfreeGateway())->isSigned($rawBody, $timestamp, $signature);
    }

    /** The customer paid $rupees for this gateway order. */
    public function pay(string $id, float $rupees, string $currency = 'INR', string $state = 'paid'): void
    {
        $this->states[$id] = ['state' => $state, 'payment' => [
            'payment_id' => 'pay-' . $id . '-' . $state, 'amount' => (int) round($rupees * 100), 'currency' => $currency, 'method' => 'upi', 'message' => $state === 'failed' ? 'Declined by the bank.' : null, 'raw' => [],
        ]];
    }

    private function reach(): void
    {
        if ($this->down) {
            throw new GatewayException('no answer', unreachable: true);
        }
    }
}

/** Fresh settings, delivery methods and PIN code rules, with online payment through a fake gateway in live mode: test payments are no sales. */
function shop(array $settings = []): FakeGateway
{
    Config::override(['cashfree.app_id' => 'test-app', 'cashfree.secret_key' => 'test-secret', 'cashfree.mode' => 'production', 'cashfree.api' => 'http://127.0.0.1:9']);
    foreach (['settings', 'coupon_redemptions', 'shipping_methods', 'pincode_rules', 'rate_limits', 'notifications', 'email_outbox'] as $table) {
        Db::exec("DELETE FROM $table");
    }
    Settings::flush();
    Settings::update($settings + ['cod_fee' => 40, 'cod_max_order' => 5000, 'seller' => ['name' => 'GIMT', 'state' => 'Uttar Pradesh', 'gstin' => '']]);
    Db::insertMany('shipping_methods', [
        ['code' => 'standard', 'name' => 'Standard delivery', 'base_charge' => 49, 'base_weight_grams' => 1000, 'per_500g_charge' => 20, 'free_above' => 499, 'eta_min_days' => 3, 'eta_max_days' => 6, 'sort_order' => 1],
        ['code' => 'express', 'name' => 'Express delivery', 'base_charge' => 99, 'base_weight_grams' => 1000, 'per_500g_charge' => 40, 'free_above' => null, 'eta_min_days' => 1, 'eta_max_days' => 2, 'sort_order' => 2],
    ]);
    Db::insertMany('pincode_rules', [
        ['prefix' => '19', 'is_serviceable' => 1, 'cod_available' => 0, 'extra_charge' => 50, 'extra_days' => 3],
        ['prefix' => '194', 'is_serviceable' => 0, 'cod_available' => 0, 'extra_charge' => 0, 'extra_days' => 0],
    ]);
    $gateway = new FakeGateway();
    PaymentService::useGateway($gateway);
    return $gateway;
}

/** A logged-in customer with one address. */
final class Shopper
{
    public readonly Browser $browser;
    public readonly int $id;
    public readonly int $address;
    public readonly string $email;

    public function __construct(string $pincode = '110001', string $state = 'Delhi')
    {
        static $n = 0;
        $n++;
        $this->email = "shopper$n@example.com";
        $this->id = Db::insert('users', ['name' => "Shopper $n", 'email' => $this->email, 'phone' => '98765432' . sprintf('%02d', $n), 'password_hash' => 'x']);
        $this->address = Db::insert('addresses', ['user_id' => $this->id, 'name' => "Shopper $n", 'phone' => '9876543210', 'line1' => 'House 1', 'city' => 'City', 'state' => $state, 'pincode' => $pincode, 'is_default' => 1]);
        $this->browser = new Browser();
        $token = Auth::newToken();
        Db::insert('sessions', ['token_hash' => hash('sha256', $token), 'user_id' => $this->id, 'expires_at' => date('Y-m-d H:i:s', time() + 3600)]);
        $this->browser->cookies['gimt_session'] = $token;
    }

    public function send(string $method, string $path, ?array $body = null, array $headers = []): array
    {
        return $this->browser->send($method, $path, $body, $headers);
    }

    /** @param array<int, int> $quantities */
    public function fill(array $quantities, ?string $coupon = null): ?array
    {
        foreach ($quantities as $productId => $qty) {
            $reply = $this->send('POST', '/cart/items', ['product_id' => $productId, 'qty' => $qty]);
            same(200, $reply['status'], json_encode($reply['error']));
        }
        if ($coupon !== null) {
            $reply = $this->send('POST', '/cart/coupon', ['code' => $coupon]);
            same(200, $reply['status'], json_encode($reply['error']));
        }
        return $reply['data'] ?? null;
    }

    /** Places the order for whatever the quote says. */
    public function checkout(string $payment = 'cashfree', array $input = []): array
    {
        $quote = $this->send('POST', '/checkout/quote', ['address_id' => $this->address, 'payment_method' => $payment]);
        return $this->send('POST', '/checkout', $input + [
            'address_id' => $this->address,
            'payment_method' => $payment,
            'expected_total' => $quote['data']['cart']['totals']['grand_total'] ?? 0,
            'idempotency_key' => bin2hex(random_bytes(16)),
        ]);
    }

    /** @return array the orders row */
    public function order(array $quantities, string $payment = 'cashfree', ?string $coupon = null, array $input = []): array
    {
        $this->fill($quantities, $coupon);
        $reply = $this->checkout($payment, $input);
        same(200, $reply['status'], json_encode($reply['error']));
        return orderRow($reply['data']['order_number']);
    }

    /** An online order that is already paid. */
    public function paidOrder(FakeGateway $gateway, array $quantities, ?string $coupon = null): array
    {
        $order = $this->order($quantities, 'cashfree', $coupon);
        $gateway->pay("{$order['order_number']}-1", (float) $order['grand_total']);
        same('paid', $this->send('POST', "/orders/{$order['order_number']}/verify-payment")['data']['status']);
        return orderRow($order['order_number']);
    }
}

function orderRow(string $number): array
{
    return Db::one('SELECT * FROM orders WHERE order_number = ?', [$number]) ?? throw new RuntimeException("no order $number");
}

function stockOf(int $productId): int
{
    return Db::value('SELECT stock_qty FROM products WHERE id = ?', [$productId]);
}

function makeCoupon(string $code, array $values = []): int
{
    return Db::insert('coupons', $values + ['code' => $code, 'title' => "Coupon $code", 'type' => 'percent', 'value' => 10]);
}

/** A digital product with one real file; returns [product id, file id]. */
function makeEbook(array $values = [], string $content = 'PDF content, 26 bytes long'): array
{
    $productId = makeProduct($values + ['type' => 'digital', 'stock_qty' => 0, 'price' => '199.00', 'mrp' => '249.00']);
    $path = bin2hex(random_bytes(20)) . '.pdf';
    if (!is_dir(Config::storage('ebooks'))) {
        mkdir(Config::storage('ebooks'), 0775, true);
    }
    file_put_contents(Config::storage("ebooks/$path"), $content);
    $fileId = Db::insert('digital_files', ['product_id' => $productId, 'title' => 'Polity notes', 'storage_path' => $path, 'original_name' => 'polity.pdf', 'size_bytes' => strlen($content)]);
    return [$productId, $fileId];
}

function makeCategory(string $slug, ?int $parentId = null): int
{
    $id = Db::insert('categories', ['name' => ucfirst($slug), 'slug' => $slug, 'parent_id' => $parentId]);
    CategoryTree::flush();
    return $id;
}

/** Sends a Cashfree notification; $signature null = the correct one. */
function webhook(array $event, ?string $signature = null, ?int $time = null): array
{
    $body = json_encode($event, JSON_THROW_ON_ERROR);
    $timestamp = (string) (($time ?? time()) * 1000);
    $signature ??= base64_encode(hash_hmac('sha256', $timestamp . $body, 'test-secret', true));
    return (new Browser())->send('POST', '/webhooks/cashfree', $event, ['x-webhook-timestamp' => $timestamp, 'x-webhook-signature' => $signature, 'x-gimt-client' => '']);
}

function paymentEvent(string $gatewayOrderId, float $amount, string $type = 'PAYMENT_SUCCESS_WEBHOOK', string $status = 'SUCCESS', string $currency = 'INR'): array
{
    return ['type' => $type, 'event_time' => date(DATE_ATOM), 'data' => [
        'order' => ['order_id' => $gatewayOrderId, 'order_amount' => $amount, 'order_currency' => $currency],
        'payment' => ['cf_payment_id' => 991, 'payment_status' => $status, 'payment_amount' => $amount, 'payment_currency' => $currency, 'payment_group' => 'upi'],
    ]];
}
