<?php
declare(strict_types=1);

use Gimt\Admin\Common\ContentChange;
use Gimt\Core\Db;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\CategoryTree;
use Gimt\Support\ProductCards;
use Gimt\Support\Settings;

/** What staff change in the admin panel and what shoppers then get. */
require_once __DIR__ . '/commerce_support.php';

$gateway = shop();

test('the free delivery limit is the same in settings, shipping and the cart', static function (): void {
    same(499, (int) Settings::get('free_shipping_above'));
    Settings::update(['free_shipping_above' => 799]);
    same('799.00', Db::value("SELECT free_above FROM shipping_methods WHERE code = 'standard'"));
    $shopper = new Shopper();
    $book = makeProduct(['price' => '600.00', 'mrp' => '700.00', 'weight_grams' => 400]);
    same(49, (int) $shopper->fill([$book => 1])['totals']['shipping_total'], '600 is no longer enough');

    Db::update('shipping_methods', ['free_above' => 599], ['code' => 'standard']);
    ContentChange::published();
    same(599, (int) (new Browser())->send('GET', '/site')['data']['settings']['free_shipping_above'], 'the site text follows the shipping method');
    same(0, (int) $shopper->send('GET', '/cart')['data']['totals']['shipping_total']);

    Settings::update(['free_shipping_above' => 0]);
    same([null, 0], [Db::value("SELECT free_above FROM shipping_methods WHERE code = 'standard'"), (int) Settings::get('free_shipping_above')], '0 switches free delivery off');
    same(49, (int) $shopper->send('GET', '/cart')['data']['totals']['shipping_total']);
});

test('hiding a parent category hides the products below it', static function (): void {
    $parent = makeCategory('hide-parent');
    $product = makeProduct(['category_id' => makeCategory('hide-child', $parent)]);
    $slug = Db::value('SELECT slug FROM products WHERE id = ?', [$product]);
    same([1, 200], [ProductCards::count('p.id = ?', [$product]), (new Browser())->send('GET', "/products/$slug")['status']]);
    Db::update('categories', ['is_active' => 0], ['id' => $parent]);
    CategoryTree::flush();
    same([0, 404], [ProductCards::count('p.id = ?', [$product]), (new Browser())->send('GET', "/products/$slug")['status']]);
});

test('cron finishes refunds the gateway never answered', static function () use ($gateway): void {
    $order = (new Shopper())->paidOrder($gateway, [makeProduct() => 1]);
    $gateway->down = true;
    $id = PaymentService::refund($order['id'], 12900, 'No answer', 'gateway', null);
    $gateway->down = false;
    same([0, 'pending'], [PaymentService::syncPendingRefunds(), Db::value('SELECT status FROM refunds WHERE id = ?', [$id])], 'a new refund is left alone');
    Db::exec('UPDATE refunds SET created_at = NOW() - INTERVAL 11 MINUTE WHERE id = ?', [$id]);
    $gateway->down = true;
    same([1, 'pending'], [PaymentService::syncPendingRefunds(), Db::value('SELECT status FROM refunds WHERE id = ?', [$id])], 'still no answer');
    $gateway->down = false;
    same([1, 'success', 'refunded'], [PaymentService::syncPendingRefunds(), Db::value('SELECT status FROM refunds WHERE id = ?', [$id]), orderRow($order['order_number'])['payment_status']]);
    same(0, PaymentService::syncPendingRefunds());
});

test('authors see whether their review is approved, other shoppers do not', static function (): void {
    $shopper = new Shopper();
    $product = makeProduct();
    Db::insert('reviews', ['product_id' => $product, 'user_id' => $shopper->id, 'author_name' => 'A', 'rating' => 4, 'status' => 'approved']);
    same('approved', $shopper->send('GET', '/account/reviews')['data'][0]['status']);
    $slug = Db::value('SELECT slug FROM products WHERE id = ?', [$product]);
    check(!isset($shopper->send('GET', "/products/$slug/reviews")['data'][0]['status']), 'the public list has no status');
});
