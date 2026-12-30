<?php
declare(strict_types=1);

use Gimt\Core\Request;
use Gimt\Core\Router;
use Gimt\Store\Account\AccountController;
use Gimt\Store\Account\AddressController;
use Gimt\Store\Cart\CartController;
use Gimt\Store\Cart\CartService;
use Gimt\Store\Checkout\CheckoutController;
use Gimt\Store\Library\LibraryController;
use Gimt\Store\Orders\OrderController;
use Gimt\Store\Payments\WebhookController;
use Gimt\Store\Shipping\ShippingController;
use Gimt\Store\Wishlist\WishlistController;
use Gimt\Support\Auth;
use Gimt\Support\Features;
use Gimt\Support\Hooks;

return static function (Router $r): void {
    Hooks::on('user.login', static fn (array $user, Request $request) => CartService::mergeGuest($user['id'], $request->cookie('gimt_cart')));

    $r->get('/shipping/check', [ShippingController::class, 'check']);
    $r->post('/orders/track', [OrderController::class, 'track'], [Features::need('order_tracking')]);
    $r->post('/webhooks/cashfree', [WebhookController::class, 'cashfree']);

    $r->get('/cart', [CartController::class, 'show']);
    $r->post('/cart/items', [CartController::class, 'add'], [Features::need('buying')]);
    $r->post('/cart/items/bulk', [CartController::class, 'addMany'], [Features::need('buying')]);
    $r->patch('/cart/items/{id:int}', [CartController::class, 'update'], [Features::need('buying')]);
    $r->delete('/cart/items/{id:int}', [CartController::class, 'remove']);
    $r->post('/cart/coupon', [CartController::class, 'applyCoupon'], [Features::need('coupons')]);
    $r->delete('/cart/coupon', [CartController::class, 'removeCoupon']);

    $r->group('', [Auth::requireUser()], static function (Router $r): void {
        $r->get('/wishlist', [WishlistController::class, 'index'], [Features::need('wishlist')]);
        $r->post('/wishlist/merge', [WishlistController::class, 'merge'], [Features::need('wishlist')]);
        $r->put('/wishlist/{product_id:int}', [WishlistController::class, 'add'], [Features::need('wishlist')]);
        $r->delete('/wishlist/{product_id:int}', [WishlistController::class, 'remove'], [Features::need('wishlist')]);

        $r->post('/checkout/quote', [CheckoutController::class, 'quote'], [Features::need('buying')]);
        $r->post('/checkout', [CheckoutController::class, 'place'], [Features::need('buying')]);
        $r->post('/orders/{number}/pay', [OrderController::class, 'pay']);
        $r->post('/orders/{number}/verify-payment', [OrderController::class, 'verifyPayment']);
        $r->post('/orders/{number}/simulate-payment', [OrderController::class, 'simulatePayment']);

        $r->get('/account', [AccountController::class, 'show']);
        $r->get('/account/addresses', [AddressController::class, 'index']);
        $r->post('/account/addresses', [AddressController::class, 'create']);
        $r->put('/account/addresses/{id:int}', [AddressController::class, 'update']);
        $r->delete('/account/addresses/{id:int}', [AddressController::class, 'delete']);
        $r->get('/account/orders', [OrderController::class, 'index']);
        $r->get('/account/orders/{number}', [OrderController::class, 'show']);
        $r->post('/account/orders/{number}/cancel', [OrderController::class, 'cancel'], [Features::need('order_cancel')]);
        $r->post('/account/orders/{number}/reorder', [OrderController::class, 'reorder'], [Features::need('reorder')]);
        $r->post('/account/orders/{number}/returns', [OrderController::class, 'requestReturn'], [Features::need('returns')]);
        $r->get('/account/orders/{number}/invoice', [OrderController::class, 'invoice']);
        $r->get('/account/library', [LibraryController::class, 'index']);
        $r->post('/account/library/{entitlement_id:int}/files/{file_id:int}/link', [LibraryController::class, 'link']);
        $r->get('/downloads/{token}', [LibraryController::class, 'download']);
    });
};
