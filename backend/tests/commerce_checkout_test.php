<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderService;

require_once __DIR__ . '/commerce_support.php';

shop();

test('guest cart: cookie, limits, issues and totals', static function (): void {
    $guest = new Browser();
    same([[], null], [$guest->send('GET', '/cart')['data']['items'], $guest->cookies['gimt_cart'] ?? null]);
    $pen = makeProduct(['price' => '80.00', 'mrp' => '100.00', 'max_per_order' => 5, 'stock_qty' => 10]);
    $rare = makeProduct(['stock_qty' => 2, 'max_per_order' => 5]);
    $cart = $guest->send('POST', '/cart/items', ['product_id' => $pen, 'qty' => 2])['data'];
    check(isset($guest->cookies['gimt_cart']), 'no cart cookie');
    $cart = $guest->send('POST', '/cart/items', ['product_id' => $pen])['data'];
    same([3, 240.0, 300.0, null], [$cart['items'][0]['qty'], (float) $cart['items'][0]['line_total'], (float) $cart['items'][0]['line_mrp'], $cart['items'][0]['issue']]);
    same([3, 240.0, 60.0, 49.0, 289.0, 259.0], [$cart['totals']['item_count'], ...array_map(floatval(...), [$cart['totals']['subtotal'], $cart['totals']['product_discount'], $cart['totals']['shipping_total'], $cart['totals']['grand_total'], $cart['totals']['free_shipping_gap']])]);
    same('validation_failed', $guest->send('POST', '/cart/items', ['product_id' => $pen, 'qty' => 3])['error']['code'], 'over the limit');
    same('out_of_stock', $guest->send('POST', '/cart/items', ['product_id' => $rare, 'qty' => 3])['error']['code']);
    same(404, $guest->send('POST', '/cart/items', ['product_id' => 999999])['status']);
    same('out_of_stock', $guest->send('POST', '/cart/items', ['product_id' => makeProduct(['status' => 'draft'])])['error']['code']);
    $cart = $guest->send('POST', '/cart/items/bulk', ['items' => [['product_id' => $rare, 'qty' => 2], ['product_id' => $pen, 'qty' => 1]]])['data'];
    same([4, 2], array_column($cart['items'], 'qty'));
    same(409, $guest->send('POST', '/cart/items/bulk', ['items' => [['product_id' => $pen, 'qty' => 1], ['product_id' => $rare, 'qty' => 1]]])['status']);
    same([4, 2], array_column($guest->send('GET', '/cart')['data']['items'], 'qty'), 'a refused bulk add must change nothing');
    Db::update('products', ['stock_qty' => 1], ['id' => $rare]);
    same([null, 'Only 1 left'], array_column($guest->send('GET', '/cart')['data']['items'], 'issue'));
    $item = $cart['items'][1]['id'];
    same(404, (new Browser())->send('PATCH', "/cart/items/$item", ['qty' => 1])['status']);
    (new Browser())->send('DELETE', "/cart/items/$item");
    same(2, count($guest->send('GET', '/cart')['data']['items']), 'another visitor removed an item');
    same(1, count($guest->send('PATCH', "/cart/items/$item", ['qty' => 0])['data']['items']));
    same(0, count($guest->send('DELETE', "/cart/items/{$cart['items'][0]['id']}")['data']['items']));
});

test('the guest cart joins the account at login', static function (): void {
    $shopper = new Shopper();
    [$a, $b, $c] = [makeProduct(['max_per_order' => 3]), makeProduct(), makeProduct(['stock_qty' => 0])];
    [$ebook] = makeEbook();
    makeCoupon('MERGE10');
    $shopper->fill([$a => 2, $ebook => 1]);
    Db::exec("UPDATE users SET password_hash = ? WHERE id = ?", [password_hash('Password-1', PASSWORD_BCRYPT, ['cost' => 4]), $shopper->id]);
    $guest = new Browser();
    foreach ([$a => 2, $b => 1, $ebook => 1] as $id => $qty) {
        $guest->send('POST', '/cart/items', ['product_id' => $id, 'qty' => $qty]);
    }
    $guest->send('POST', '/cart/coupon', ['code' => 'merge10']);
    Db::exec('INSERT INTO cart_items (cart_id, product_id, qty) SELECT cart_id, ?, 1 FROM cart_items WHERE product_id = ?', [$c, $b]);
    $state = $guest->send('POST', '/auth/login', ['email' => $shopper->email, 'password' => 'Password-1']);
    same([200, 5], [$state['status'], $state['data']['cart_count']]);
    check(!isset($guest->cookies['gimt_cart']), 'the guest cookie is still there');
    $cart = $guest->send('GET', '/cart')['data'];
    same([$a => 3, $ebook => 1, $b => 1], array_combine(array_map(static fn (array $i): int => $i['product']['id'], $cart['items']), array_column($cart['items'], 'qty')));
    same('MERGE10', $cart['coupon']['code']);
});

test('quote: PIN codes, delivery options, payment options', static function (): void {
    $shopper = new Shopper('190001');
    $book = makeProduct(['price' => '300.00', 'mrp' => '300.00', 'weight_grams' => 700]);
    same('conflict', $shopper->send('POST', '/checkout/quote', [])['error']['code'], 'empty cart');
    $shopper->fill([$book => 1]);
    $quote = $shopper->send('POST', '/checkout/quote', ['address_id' => $shopper->address, 'shipping_method' => 'express', 'payment_method' => 'cod'])['data'];
    same([['standard', 99], ['express', 149]], array_map(static fn (array $o): array => [$o['code'], $o['charge']], $quote['shipping_options']));
    same([true, false], array_column($quote['payment_options'], 'available'));
    same([449, 0], [$quote['cart']['totals']['grand_total'], $quote['cart']['totals']['cod_fee']]);
    same(date('Y-m-d', strtotime('+4 days')) . 'T00:00:00+05:30', $quote['shipping_options'][1]['eta_from']);

    $delhi = new Shopper('110001');
    $delhi->fill([$book => 2]);
    $quote = $delhi->send('POST', '/checkout/quote', ['address_id' => $delhi->address, 'payment_method' => 'cod'])['data'];
    same([0, 40, 640, 0], [$quote['cart']['totals']['shipping_total'], $quote['cart']['totals']['cod_fee'], $quote['cart']['totals']['grand_total'], $quote['cart']['totals']['free_shipping_gap']]);

    $leh = new Shopper('194101');
    $leh->fill([$book => 1]);
    $quote = $leh->send('POST', '/checkout/quote', ['address_id' => $leh->address])['data'];
    same([false, []], [$quote['serviceable'], $quote['shipping_options']]);
    check(str_contains($quote['message'], '194101'), 'no reason given');
    same(['address_id'], array_keys($leh->checkout()['error']['fields']));

    same([true, true], array_slice(array_values((new Browser())->send('GET', '/shipping/check?pincode=110001')['data']), 1, 2));
    same([true, false], array_slice(array_values((new Browser())->send('GET', '/shipping/check?pincode=190001')['data']), 1, 2));
    same([false, false, null], array_slice(array_values((new Browser())->send('GET', '/shipping/check?pincode=194101')['data']), 1, 3));
    same(422, (new Browser())->send('GET', '/shipping/check?pincode=0123')['status']);
});

test('COD order: totals, snapshot, stock, cart, invoice, delivery', static function (): void {
    $shopper = new Shopper('201301', 'uttar pradesh');
    $book = makeProduct(['price' => '118.00', 'mrp' => '150.00', 'gst_rate' => '18.00', 'stock_qty' => 5, 'weight_grams' => 600]);
    $order = $shopper->order([$book => 2], 'cod', null, ['gstin' => '09AAACH7409R1ZZ', 'business_name' => 'GIMT', 'customer_note' => "Ring\nthe bell"]);
    same(['placed', 'unpaid', '236.00', '36.00', '69.00', '40.00', '345.00', null, null], [
        $order['status'], $order['payment_status'], $order['subtotal'], $order['tax_total'], $order['shipping_total'], $order['cod_fee'], $order['grand_total'], $order['invoice_number'], $order['expires_at'],
    ]);
    same([3, 0], [stockOf($book), count($shopper->send('GET', '/cart')['data']['items'])]);
    same(2, Db::value('SELECT sold_count FROM products WHERE id = ?', [$book]));
    same(404, $shopper->send('GET', "/account/orders/{$order['order_number']}/invoice")['status']);
    $detail = OrderService::detail($order['id']);
    same([true, false, false, 'House 1', 'Standard delivery'], [$detail['can_cancel'], $detail['can_pay'], $detail['items'][0]['can_return'], $detail['address']['line1'], $detail['shipping_method']]);

    throws('conflict', static fn () => OrderService::transition($order['id'], 'packed', null, null));
    foreach (['processing', 'packed'] as $status) {
        OrderService::transition($order['id'], $status, null, null);
    }
    throws('conflict', static fn () => OrderService::cancel($order['id'], 'Too late', $shopper->id));
    same(['shipped', 'cancelled'], OrderService::nextStatuses(orderRow($order['order_number'])));
    OrderService::ship($order['id'], ['courier' => 'India Post', 'tracking_number' => 'EU1', 'eta' => '2027-01-05'], null);
    throws('conflict', static fn () => OrderService::cancel($order['id'], 'Too late', null, byAdmin: true));
    OrderService::transition($order['id'], 'out_for_delivery', null, null);
    OrderService::transition($order['id'], 'delivered', null, null);
    $detail = $shopper->send('GET', "/account/orders/{$order['order_number']}")['data'];
    same(['delivered', 'paid', 'delivered', true, true], [$detail['status'], $detail['payment_status'], $detail['shipments'][0]['status'], $detail['items'][0]['can_return'], $detail['items'][0]['can_review']]);
    same('2027-01-05T00:00:00+05:30', $detail['shipments'][0]['eta']);
    same('success', Db::value('SELECT status FROM payments WHERE order_id = ?', [$order['id']]));
    $invoice = $shopper->send('GET', "/account/orders/{$order['order_number']}/invoice")['data'];
    same([true, ['gst_rate' => 18, 'taxable' => 200, 'cgst' => 18, 'sgst' => 18, 'igst' => 0]], [$invoice['intra_state'], $invoice['tax_summary'][0]]);
    check(preg_match('#^GS/\d{4}-\d\d/\d{6}$#', $invoice['order']['invoice_number']) === 1, 'invoice number');
    same(['placed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered'], array_column($detail['events'], 'status'));
    same(6, Db::value('SELECT COUNT(*) FROM email_outbox WHERE to_email = ?', [$shopper->email]));
});

test('COD is refused for e-books, blocked PIN codes and amounts outside the limits', static function (): void {
    [$ebook] = makeEbook();
    $shopper = new Shopper();
    $shopper->fill([$ebook => 1, makeProduct() => 1]);
    same(['payment_method'], array_keys($shopper->checkout('cod')['error']['fields']));
    $big = new Shopper();
    $big->fill([makeProduct(['price' => '5000.00', 'mrp' => '5000.00']) => 1]);
    same(5040, (int) $big->send('POST', '/checkout/quote', ['address_id' => $big->address, 'payment_method' => 'cod'])['data']['cart']['totals']['grand_total'], '₹5,000 itself is allowed');
    $big->fill([makeProduct(['price' => '1.00', 'mrp' => '1.00']) => 1]);
    $reply = $big->checkout('cod');
    check(str_contains($reply['error']['message'], '₹5,000'), 'the limit is not explained');
    $far = new Shopper('190001');
    $far->fill([makeProduct() => 1]);
    same(422, $far->checkout('cod')['status']);
});

test('the total must be what the customer saw', static function (): void {
    $shopper = new Shopper();
    $book = makeProduct(['price' => '100.00', 'stock_qty' => 3]);
    $shopper->fill([$book => 2]);
    $total = $shopper->send('POST', '/checkout/quote', ['address_id' => $shopper->address])['data']['cart']['totals']['grand_total'];
    Db::update('products', ['price' => '90.00'], ['id' => $book]);
    same('price_changed', $shopper->checkout('cashfree', ['expected_total' => $total])['error']['code'], 'cheaper counts too');
    Db::insert('deals', ['product_id' => $book, 'deal_price' => '70.00', 'starts_at' => '2020-01-01 00:00:00', 'ends_at' => '2099-01-01 00:00:00']);
    same(189, $shopper->send('POST', '/checkout/quote', ['address_id' => $shopper->address])['data']['cart']['totals']['grand_total'], 'deal price');
    Db::update('products', ['stock_qty' => 1], ['id' => $book]);
    same('out_of_stock', $shopper->checkout()['error']['code']);
    Db::update('products', ['stock_qty' => 9, 'status' => 'archived'], ['id' => $book]);
    same('out_of_stock', $shopper->checkout()['error']['code'], 'archived product');
    same([0, 9], [Db::value('SELECT COUNT(*) FROM orders WHERE user_id = ?', [$shopper->id]), stockOf($book)]);
});

test('one key, one order', static function (): void {
    $shopper = new Shopper();
    $book = makeProduct(['stock_qty' => 5]);
    $shopper->fill([$book => 1]);
    $key = ['idempotency_key' => 'attempt-0123456789', 'expected_total' => 169];
    $first = $shopper->checkout('cod', $key);
    same(200, $first['status'], json_encode($first['error']));
    same($first['data'], $shopper->checkout('cod', $key)['data']);
    same([1, 4], [Db::value('SELECT COUNT(*) FROM orders WHERE user_id = ?', [$shopper->id]), stockOf($book)]);
    $other = new Shopper();
    $other->fill([$book => 1]);
    check($other->checkout('cod', $key)['data']['order_number'] !== $first['data']['order_number'], 'keys must be per customer');
});

test('unpaid orders: a hint about the own one, and not more than three', static function (): void {
    $shopper = new Shopper();
    $rare = makeProduct(['stock_qty' => 1]);
    $first = $shopper->order([$rare => 1]);
    check(str_contains($shopper->checkout()['error']['message'], "reserved by your unpaid order {$first['order_number']}"), 'no hint');
    Db::delete('carts', ['user_id' => $shopper->id]);
    $book = makeProduct();
    $shopper->order([$book => 1]);
    $shopper->checkout();
    $reply = $shopper->checkout();
    same([409, 8], [$reply['status'], stockOf($book)], $reply['error']['message']);
    same(200, $shopper->checkout('cod')['status'], 'cash orders are not affected');
});

test('coupons: conditions, categories, limits and holds', static function (): void {
    $parent = makeCategory('stationery-test');
    $child = makeCategory('pens-test', $parent);
    $pen = makeProduct(['category_id' => $child, 'price' => '100.00']);
    $book = makeProduct(['price' => '300.00', 'mrp' => '300.00']);
    makeCoupon('PENS50', ['value' => 50, 'max_discount' => 60, 'category_id' => $parent, 'min_subtotal' => 100]);
    makeCoupon('ONCE', ['type' => 'fixed', 'value' => 30, 'per_user_limit' => 1]);
    makeCoupon('FIRST', ['first_order_only' => 1]);
    makeCoupon('OLD', ['ends_at' => '2020-01-01 00:00:00']);
    makeCoupon('SHIPFREE', ['type' => 'free_shipping', 'value' => 0]);
    $shopper = new Shopper();
    $reason = static fn (string $code): string => $shopper->send('POST', '/cart/coupon', ['code' => $code])['error']['message'] ?? '';
    same('Your cart is empty.', $reason('ONCE'));
    $shopper->fill([$book => 1]);
    same(['This coupon code is not valid.', 'This coupon has expired.', 'This coupon is only for products from Stationery-test.'], [$reason('NOPE'), $reason('OLD'), $reason('PENS50')]);
    $cart = $shopper->fill([$pen => 2], 'pens50');
    same([60, 49, 59], [$cart['coupon']['discount'], $cart['totals']['shipping_total'], $cart['totals']['free_shipping_gap']], 'free delivery looks at the discounted subtotal');
    $order = orderRow($shopper->checkout()['data']['order_number']);
    same(['0.00', '60.00'], Db::column('SELECT discount FROM order_items WHERE order_id = ? ORDER BY id', [$order['id']]));
    same(['60.00', '489.00', 'PENS50'], [$order['coupon_discount'], $order['grand_total'], $order['coupon_code']]);
    OrderService::cancel($order['id'], 'Changed my mind', $shopper->id);

    $cart = $shopper->fill([], 'SHIPFREE');
    same([0, 0, 500], [$cart['coupon']['discount'], $cart['totals']['shipping_total'], $cart['totals']['grand_total']]);

    $buyer = new Shopper();
    $first = $buyer->order([$book => 1], 'cod', 'ONCE');
    same([1, 1], [Db::value("SELECT used_count FROM coupons WHERE code = 'ONCE'"), Db::value('SELECT COUNT(*) FROM coupon_redemptions WHERE order_id = ?', [$first['id']])]);
    $buyer->fill([$book => 1]);
    same('You have already used this coupon.', $buyer->send('POST', '/cart/coupon', ['code' => 'ONCE'])['error']['message']);
    same('This coupon is for your first order only.', $buyer->send('POST', '/cart/coupon', ['code' => 'FIRST'])['error']['message']);
    OrderService::cancel($first['id'], 'Wrong book', $buyer->id);
    same([0, 0], [Db::value("SELECT used_count FROM coupons WHERE code = 'ONCE'"), Db::value('SELECT COUNT(*) FROM coupon_redemptions WHERE order_id = ?', [$first['id']])]);

    $unpaid = $buyer->order([], 'cashfree', 'ONCE');
    same(0, Db::value("SELECT used_count FROM coupons WHERE code = 'ONCE'"), 'an online order counts when it is paid');
    $cart = $buyer->send('GET', '/cart')['data'];
    same([null, true], [$cart['coupon'], str_contains($cart['coupon_message'], $unpaid['order_number'])], 'the unpaid order holds the coupon');
    same('price_changed', $buyer->checkout('cashfree', ['expected_total' => 319])['error']['code'], 'a lost coupon changes the total');
});

test('cancelling puts stock back once', static function (): void {
    $shopper = new Shopper();
    $book = makeProduct(['stock_qty' => 5]);
    $order = $shopper->order([$book => 2], 'cod');
    same(3, stockOf($book));
    $path = "/account/orders/{$order['order_number']}/cancel";
    same(422, $shopper->send('POST', $path, [])['status']);
    same('cancelled', $shopper->send('POST', $path, ['reason' => 'Ordered by mistake'])['data']['status']);
    same(409, $shopper->send('POST', $path, ['reason' => 'Again'])['status']);
    throws('conflict', static fn () => OrderService::transition($order['id'], 'cancelled', null, null));
    same([5, 0], [stockOf($book), Db::value('SELECT sold_count FROM products WHERE id = ?', [$book])]);
    same('expired', Db::value('SELECT status FROM payments WHERE order_id = ?', [$order['id']]));
    same([], OrderService::nextStatuses(orderRow($order['order_number'])));
});

test('an order worth ₹0 needs no payment', static function (): void {
    [$ebook] = makeEbook();
    makeCoupon('GIFT100', ['value' => 100]);
    $shopper = new Shopper();
    $shopper->fill([$ebook => 1], 'GIFT100');
    $reply = $shopper->checkout();
    same([200, null], [$reply['status'], $reply['data']['payment']]);
    $order = orderRow($reply['data']['order_number']);
    same(['delivered', 'paid', '0.00', null], [$order['status'], $order['payment_status'], $order['grand_total'], $order['ship_line1']]);
    same(1, count($shopper->send('GET', '/account/library')['data']));
});

test('reorder adds what is still available', static function (): void {
    $shopper = new Shopper();
    [$a, $b, $c] = [makeProduct(['stock_qty' => 9]), makeProduct(), makeProduct()];
    $order = $shopper->order([$a => 4, $b => 1, $c => 1], 'cod');
    Db::update('products', ['stock_qty' => 2], ['id' => $a]);
    Db::update('products', ['status' => 'archived'], ['id' => $b]);
    Db::delete('products', ['id' => $c]);
    $cart = $shopper->send('POST', "/account/orders/{$order['order_number']}/reorder")['data'];
    same([[$a, 2]], array_map(static fn (array $i): array => [$i['product']['id'], $i['qty']], $cart['items']));
    Db::update('products', ['status' => 'archived'], ['id' => $a]);
    same('out_of_stock', $shopper->send('POST', "/account/orders/{$order['order_number']}/reorder")['error']['code']);
    same(3, count($shopper->send('GET', "/account/orders/{$order['order_number']}")['data']['items']), 'deleted products stay on the order');
});
