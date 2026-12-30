<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderService;

require_once __DIR__ . '/commerce_support.php';

$gateway = shop();

/** Every answer becomes a constant typed with its interface in api.ts; tsc reports missing, extra and wrongly typed fields. */
test('answers have exactly the shapes of api.ts', static function () use ($gateway): void {
    $code = '';
    $count = 0;
    $typed = static function (array $reply, string $type, string $meta = 'Record<string, never>') use (&$code, &$count): array {
        check($reply['data'] !== null && $reply['data'] !== [], "$type: no data, " . json_encode($reply['error']));
        $count++;
        $code .= "export const r$count: { data: $type; meta: $meta } = {$reply['response']->content()};\n";
        return $reply['data'];
    };
    $shopper = new Shopper();
    [$ebook, $file] = makeEbook(['image' => 'products/e.webp']);
    $book = makeProduct(['stock_qty' => 20, 'gst_rate' => '12.00', 'price' => '99.99', 'is_book' => 1]);
    makeCoupon('TYPES');

    $typed((new Browser())->send('GET', '/cart'), 'T.Cart');
    $typed((new Browser())->send('GET', '/shipping/check?pincode=110001'), 'T.PincodeCheck');
    $typed((new Browser())->send('GET', '/shipping/check?pincode=194101'), 'T.PincodeCheck');
    $address = $typed($shopper->send('GET', '/account/addresses'), 'T.Address[]')[0];
    $typed($shopper->send('PUT', "/account/addresses/{$address['id']}", $address), 'T.Address');
    $typed($shopper->send('POST', '/cart/items', ['product_id' => $ebook]), 'T.Cart');
    $typed($shopper->send('POST', '/cart/items/bulk', ['items' => [['product_id' => $book, 'qty' => 2]]]), 'T.Cart');
    $typed($shopper->send('POST', '/cart/coupon', ['code' => 'TYPES']), 'T.Cart');
    $quote = $typed($shopper->send('POST', '/checkout/quote', ['address_id' => $shopper->address]), 'T.CheckoutQuote');
    $placed = $typed($shopper->send('POST', '/checkout', [
        'address_id' => $shopper->address, 'payment_method' => 'cashfree', 'expected_total' => $quote['cart']['totals']['grand_total'], 'idempotency_key' => 'contract-0123456789',
    ]), 'T.CheckoutResult');
    $number = $placed['order_number'];
    $typed($shopper->send('GET', "/account/orders/$number"), 'T.OrderDetail');
    $typed($shopper->send('POST', "/orders/$number/pay"), 'T.PaymentStart');
    $gateway->pay("$number-1", $quote['cart']['totals']['grand_total']);
    $typed($shopper->send('POST', "/orders/$number/verify-payment"), '{ status: T.PaymentStatus; order_status: T.OrderStatus }');
    $id = orderRow($number)['id'];
    foreach (['processing', 'packed'] as $status) {
        OrderService::transition($id, $status, null, null);
    }
    OrderService::ship($id, ['courier' => 'India Post', 'tracking_number' => 'X1', 'tracking_url' => 'https://example.com/x1', 'eta' => '2027-01-05'], null);
    OrderService::transition($id, 'out_for_delivery', null, null);
    OrderService::transition($id, 'delivered', 'Left with the guard', null);
    $item = Db::value("SELECT id FROM order_items WHERE order_id = ? AND type = 'physical'", [$id]);
    $typed($shopper->send('POST', "/account/orders/$number/returns", ['order_item_id' => $item, 'qty' => 1, 'reason' => 'Damaged', 'details' => "Torn\ncover"]), 'T.ReturnRequest');
    $typed($shopper->send('GET', "/account/orders/$number"), 'T.OrderDetail');
    $typed($shopper->send('GET', "/account/orders/$number/invoice"), 'T.InvoiceData');
    $typed((new Browser())->send('POST', '/orders/track', ['order_number' => $number, 'contact' => $shopper->email]), 'T.TrackingResult');
    $typed($shopper->send('GET', '/account/orders'), 'T.OrderCard[]', 'T.PageMeta');
    $library = $typed($shopper->send('GET', '/account/library'), 'T.LibraryItem[]');
    $typed($shopper->send('POST', "/account/library/{$library[0]['entitlement_id']}/files/$file/link"), 'T.DownloadLink');
    $typed($shopper->send('POST', "/account/orders/$number/reorder"), 'T.Cart');
    $typed($shopper->send('PUT', "/wishlist/$book"), '{ ids: number[] }');
    $typed($shopper->send('GET', '/wishlist'), 'T.ProductCard[]');
    $typed($shopper->send('GET', '/account'), 'T.AccountOverview');
    $cod = (new Shopper())->order([$book => 1], 'cod');
    $code .= 'export const cod: T.OrderDetail = ' . json_encode(OrderService::detail($cod['id'])) . ";\n";

    $frontend = strtr(dirname(__DIR__, 2), '\\', '/') . '/frontend';
    $path = Config::storage('commerce-contract.ts');
    file_put_contents($path, "import type * as T from '$frontend/src/types/api';\n$code");
    exec('node ' . escapeshellarg("$frontend/node_modules/typescript/bin/tsc") . ' --noEmit --strict --skipLibCheck --types "" --module esnext --moduleResolution bundler ' . escapeshellarg($path) . ' 2>&1', $output, $exit);
    check($exit === 0, "tsc on $count answers:\n" . implode("\n", array_slice($output, 0, 30)));
});
