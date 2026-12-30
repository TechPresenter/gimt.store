<?php
declare(strict_types=1);

use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\Auth;
use Gimt\Support\Settings;

/** Cases found in the review of the way from the cart to the order pages. */
require_once __DIR__ . '/commerce_support.php';

$gateway = shop();

$deliver = static function (array $order): void {
    foreach (['processing', 'packed', 'shipped', 'out_for_delivery', 'delivered'] as $status) {
        OrderService::transition($order['id'], $status, null, null);
    }
};
$cart = static fn (Shopper $shopper): array => $shopper->send('GET', '/cart')['data']['items'];

test('the cart names the unpaid order that holds its products', static function () use ($cart): void {
    $shopper = new Shopper();
    [$rare, $other] = [makeProduct(['name' => 'Rare', 'stock_qty' => 2]), makeProduct()];
    $number = $shopper->order([$rare => 2])['order_number'];
    $shopper->fill([$other => 1]);
    $seen = static fn (array $items): array => array_map(static fn (array $i): array => [$i['issue'], $i['unpaid_order']], $items);
    same([["Reserved by your unpaid order $number", $number], [null, null]], $seen($cart($shopper)));
    $quote = $shopper->send('POST', '/checkout/quote', ['address_id' => $shopper->address])['data']['cart']['items'];
    same([["Reserved by your unpaid order $number", $number], [null, null]], $seen($quote));
    same("Rare: reserved by your unpaid order $number. Pay for that order, or cancel it to order again.", $shopper->checkout()['error']['message']);

    $stranger = new Shopper();
    Db::insert('carts', ['user_id' => $stranger->id]);
    Db::exec('INSERT INTO cart_items (cart_id, product_id, qty) SELECT id, ?, 1 FROM carts WHERE user_id = ?', [$rare, $stranger->id]);
    same([['Out of stock', null]], $seen($cart($stranger)), 'the order belongs to somebody else');

    // With enough stock nothing is wrong, but the customer should know before ordering twice.
    Db::update('products', ['stock_qty' => 5], ['id' => $rare]);
    same([null, $number], $seen($cart($shopper))[0]);
    $shopper->send('POST', "/account/orders/$number/cancel", ['reason' => 'Changed my mind']);
    same([null, null], $seen($cart($shopper))[0]);
});

test('ordering an unpaid order again does not double the cart', static function () use ($gateway, $cart): void {
    $shopper = new Shopper();
    $book = makeProduct();
    $number = $shopper->order([$book => 2])['order_number'];
    $shopper->send('POST', "/account/orders/$number/cancel", ['reason' => 'Changed my mind']);
    $quantity = static fn (): ?int => $cart($shopper)[0]['qty'] ?? null;
    $again = static fn (): int => $shopper->send('POST', "/account/orders/$number/reorder")['status'];
    same([200, 2], [$again(), $quantity()], 'the cart still had them');
    $shopper->send('PATCH', '/cart/items/' . $cart($shopper)[0]['id'], ['qty' => 1]);
    same([200, 2], [$again(), $quantity()], 'topped up to what was ordered');
    $shopper->send('DELETE', '/cart/items/' . $cart($shopper)[0]['id']);
    same([200, 2], [$again(), $quantity()], 'an empty cart');

    $paid = $shopper->paidOrder($gateway, []);
    same(null, $quantity());
    $shopper->fill([$book => 1]);
    $shopper->send('POST', "/account/orders/{$paid['order_number']}/reorder");
    same(3, $quantity(), 'a paid order left the cart, so it is added');
});

test('a browser that believes it is signed in is told when the session is over', static function () use ($cart): void {
    $shopper = new Shopper();
    $item = $shopper->fill([makeProduct() => 1])['items'][0]['id'];
    $believes = ['X-GIMT-Signed-In' => '1'];
    same(200, $shopper->send('GET', '/cart', null, $believes)['status']);
    unset($shopper->browser->cookies['gimt_session']);
    foreach ([['GET', '/cart', null], ['PATCH', "/cart/items/$item", ['qty' => 2]], ['DELETE', "/cart/items/$item", null], ['POST', '/cart/items', ['product_id' => makeProduct()]], ['DELETE', '/cart/coupon', null]] as [$method, $path, $body]) {
        $reply = $shopper->send($method, $path, $body, $believes);
        same([401, 'unauthenticated'], [$reply['status'], $reply['error']['code'] ?? null], "$method $path");
    }
    same(null, $shopper->send('GET', '/auth/me', null, $believes)['data']['user'], 'asking who is signed in is never refused');
    same([], $cart($shopper), 'without the header the visitor is a guest');
    same(1, Db::value('SELECT ci.qty FROM cart_items ci JOIN carts c ON c.id = ci.cart_id WHERE c.user_id = ?', [$shopper->id]));
});

test('orders link to the present address of a product', static function () use ($gateway, $deliver): void {
    $shopper = new Shopper();
    [$book, $gone] = [makeProduct(['slug' => 'old-address']), makeProduct(['slug' => 'gone'])];
    $order = $shopper->paidOrder($gateway, [$book => 1, $gone => 1]);
    $deliver($order);
    Db::update('products', ['slug' => 'new-address'], ['id' => $book]);
    Db::delete('products', ['id' => $gone]);
    $items = $shopper->send('GET', "/account/orders/{$order['order_number']}")['data']['items'];
    same(['new-address', 'gone'], array_column($items, 'slug'));
    same(['new-address', 'gone'], array_column($shopper->send('GET', '/account/orders')['data'][0]['items'], 'slug'));
    same(201, $shopper->send('POST', "/products/{$items[0]['slug']}/reviews", ['rating' => 5])['status']);
});

test('the order says how many pieces can still be returned', static function () use ($gateway, $deliver): void {
    $shopper = new Shopper();
    [$ebook] = makeEbook();
    $order = $shopper->paidOrder($gateway, [makeProduct() => 3, $ebook => 1]);
    $path = "/account/orders/{$order['order_number']}";
    $items = static fn (): array => array_map(static fn (array $i): array => [$i['returnable_qty'], $i['can_return']], $shopper->send('GET', $path)['data']['items']);
    same([[0, false], [0, false]], $items(), 'not delivered yet');
    $deliver($order);
    same([[3, true], [0, false]], $items());
    $item = $shopper->send('GET', $path)['data']['items'][0]['id'];
    $return = static fn (int $qty): int => $shopper->send('POST', "$path/returns", ['order_item_id' => $item, 'qty' => $qty, 'reason' => 'Damaged'])['status'];
    same([201, [2, true]], [$return(1), $items()[0]], 'one piece is in an open request');
    same([422, 201, [0, false]], [$return(3), $return(2), $items()[0]]);
});

test('the cart says that an e-book is already in the library', static function () use ($gateway, $cart): void {
    $shopper = new Shopper();
    [$ebook] = makeEbook();
    $book = makeProduct();
    $owned = static fn (): array => array_column($cart($shopper), 'in_library');
    $order = $shopper->paidOrder($gateway, [$ebook => 1, $book => 1]);
    $shopper->fill([$ebook => 1, $book => 1]);
    same([true, false], $owned());
    same(200, $shopper->checkout()['status'], 'it can still be bought, for example as a gift');
    PaymentService::refund($order['id'], PaymentService::refundable($order['id']), 'Everything back', 'manual', null);
    same([false, false], $owned(), 'a full refund took it out of the library');
});

test('a confirmation link that was opened twice still says yes', static function (): void {
    $shopper = new Shopper();
    $open = static function (string $token): array {
        $reply = (new Browser())->send('POST', '/auth/verify-email', ['token' => $token]);
        return [$reply['status'], $reply['data']['message'] ?? $reply['error']['fields']['token'] ?? null];
    };
    $token = Auth::issueToken($shopper->id, 'email_verify', 3600);
    same([200, 'Thank you. Your e-mail address is confirmed.'], $open($token));
    same([200, 'Your e-mail address is already confirmed.'], $open($token));

    $other = new Shopper();
    $late = Auth::issueToken($other->id, 'email_verify', -1);
    same(422, $open($late)[0], 'expired and not confirmed');
    same(422, $open(Auth::newToken())[0], 'unknown');
    $reset = Auth::issueToken($shopper->id, 'password_reset', 3600);
    same(422, $open($reset)[0], 'a link for something else');
});

test('the site says whether the seller is registered for GST', static function (): void {
    same(false, Settings::site()['gst_registered']);
    Settings::update(['seller' => ['gstin' => '09AAACH7409R1ZZ']]);
    same(true, Settings::site()['gst_registered']);
    Settings::update(['seller' => ['gstin' => '']]);
});
