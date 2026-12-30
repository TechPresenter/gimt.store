<?php
declare(strict_types=1);

use Gimt\Core\Db;

require_once __DIR__ . '/admin_ops_fixtures.php';

$admin = signIn('manager');
$day = static fn (int $offset): string => date('Y-m-d', time() + $offset * 86400);
$coupon = ['code' => 'save10', 'title' => 'Save 10%', 'type' => 'percent', 'value' => 10, 'max_discount' => 200, 'min_subtotal' => 499, 'is_public' => true, 'is_active' => true];

test('coupons are stored in capitals and codes are unique', static function () use ($admin, $coupon, $day): void {
    $created = $admin->send('POST', '/admin/coupons', ['ends_at' => $day(5)] + $coupon);
    same([201, 'SAVE10', $day(5) . 'T23:59:59+05:30', 0, null], [$created['status'], $created['data']['code'], $created['data']['ends_at'], $created['data']['discount_given'], $created['data']['category_name']]);
    same(['code'], array_keys($admin->send('POST', '/admin/coupons', ['code' => 'Save10'] + $coupon)['error']['fields']));
    $other = $admin->send('POST', '/admin/coupons', ['code' => 'OTHER-1'] + $coupon)['data']['id'];
    same(422, $admin->send('PUT', "/admin/coupons/$other", ['code' => 'SAVE10'] + $coupon)['status']);
    same(1, Db::value("SELECT COUNT(*) FROM audit_logs WHERE action = 'coupon.create' AND entity_id = ?", [$created['data']['id']]));
});

test('coupon values stay within their limits', static function () use ($admin, $coupon, $day): void {
    $problem = static fn (array $change): array => array_keys($admin->send('POST', '/admin/coupons', $change + ['code' => 'NEW1'] + $coupon)['error']['fields'] ?? []);
    same([['value'], ['value'], ['value'], ['code'], ['category_id'], ['ends_at'], ['usage_limit'], ['type']], [
        $problem(['value' => 91]), $problem(['value' => 0]), $problem(['type' => 'fixed', 'value' => 0]), $problem(['code' => 'A B C']), $problem(['category_id' => 999]),
        $problem(['starts_at' => $day(3), 'ends_at' => $day(1)]), $problem(['usage_limit' => 0]), $problem(['type' => 'gift']),
    ]);
    $free = $admin->send('POST', '/admin/coupons', ['code' => 'SHIPFREE', 'type' => 'free_shipping', 'value' => 50] + $coupon)['data'];
    same([0, null], [$free['value'], $free['max_discount']]);
});

test('a used coupon can be switched off but not deleted', static function () use ($admin, $coupon): void {
    $id = $admin->send('POST', '/admin/coupons', ['code' => 'USED'] + $coupon)['data']['id'];
    $buyer = Db::insert('users', ['name' => 'B', 'email' => 'coupon-buyer@ops.test', 'password_hash' => '!']);
    $order = makeOrder($buyer, [[makeProduct(), '100.00', 1, '0', null, null, '10.50']]);
    Db::insert('coupon_redemptions', ['coupon_id' => $id, 'user_id' => $buyer, 'order_id' => $order, 'amount' => '10.50']);
    same(409, $admin->send('DELETE', "/admin/coupons/$id")['status']);
    same(10.5, $admin->send('GET', '/admin/coupons?q=used')['data'][0]['discount_given']);
    same(false, $admin->send('PUT', "/admin/coupons/$id", ['code' => 'USED', 'is_active' => false] + $coupon)['data']['is_active']);
    Db::delete('coupon_redemptions', ['coupon_id' => $id]);
    same(200, $admin->send('DELETE', "/admin/coupons/$id")['status']);
    same(404, $admin->send('DELETE', "/admin/coupons/$id")['status']);
});

test('personal coupons of e-mail flows are listed only when asked for', static function () use ($admin, $coupon): void {
    $admin->send('POST', '/admin/coupons', ['code' => 'FORALL'] + $coupon);
    $personal = $admin->send('POST', '/admin/coupons', ['code' => 'THANKS-7KQ4MX'] + $coupon)['data']['id'];
    Db::insert('email_coupons', ['coupon_id' => $personal, 'flow_id' => 1, 'step_id' => 's1', 'run_id' => 1, 'email' => 'asha@ops.test']);
    $list = static fn (string $query): array => array_column($admin->send('GET', "/admin/coupons?per_page=100$query")['data'], 'is_personal', 'code');
    $usual = $list('');
    same([false, false], [$usual['FORALL'], isset($usual['THANKS-7KQ4MX'])]);
    same(count($usual), $admin->send('GET', '/admin/coupons')['meta']['total'], 'the total leaves them out too');
    same([['THANKS-7KQ4MX' => true], ['THANKS-7KQ4MX' => true], []], [$list('&kind=personal'), $list('&q=thanks-7'), $list('&kind=personal&q=forall')]);
    same(true, $admin->send('PUT', "/admin/coupons/$personal", ['is_active' => false])['data']['is_personal'], 'can be switched off like any other');
});

test('search takes % and _ literally', static function () use ($admin): void {
    same(0, $admin->send('GET', '/admin/coupons?q=' . urlencode('%_%'))['meta']['total']);
});

test('deals must be cheaper and may not overlap for one product', static function () use ($admin, $day): void {
    $product = makeProduct(['price' => '80.00']);
    $deal = ['product_id' => $product, 'deal_price' => 60, 'starts_at' => $day(1), 'ends_at' => $day(3), 'is_active' => true];
    $send = static fn (array $change, string $method = 'POST', string $id = ''): array => $admin->send($method, "/admin/deals$id", $change + $deal);
    $created = $send([]);
    same([201, 60, 80], [$created['status'], $created['data']['deal_price'], $created['data']['product']['price']]);
    $id = $created['data']['id'];
    $fields = static fn (array $answer): array => array_keys($answer['error']['fields'] ?? []);
    same([['deal_price'], ['deal_price'], ['ends_at'], ['product_id'], ['starts_at'], ['starts_at']], [
        $fields($send(['deal_price' => 80])), $fields($send(['deal_price' => 0])), $fields($send(['ends_at' => $day(0)])), $fields($send(['product_id' => 999_999])),
        $fields($send(['starts_at' => $day(3), 'ends_at' => $day(9)])), $fields($send(['starts_at' => $day(-5), 'ends_at' => $day(9)])),
    ]);
    same(201, $send(['starts_at' => $day(4), 'ends_at' => $day(6)])['status'], 'the next period is free');
    $off = $send(['is_active' => false]);
    same(201, $off['status'], 'a deal that is switched off may overlap');
    same(['starts_at'], $fields($send([], 'PUT', "/{$off['data']['id']}")), 'switching it on checks again');
    same(200, $send(['deal_price' => 55.5], 'PUT', "/$id")['status'], 'a deal does not clash with itself');
});

test('only one deal of the day at a time', static function () use ($admin, $day): void {
    $deal = ['deal_price' => 50, 'starts_at' => $day(1), 'ends_at' => $day(3), 'is_active' => true, 'is_deal_of_day' => true];
    same(201, $admin->send('POST', '/admin/deals', ['product_id' => makeProduct()] + $deal)['status']);
    $second = ['product_id' => makeProduct()];
    same(['is_deal_of_day'], array_keys($admin->send('POST', '/admin/deals', $second + $deal)['error']['fields']));
    same(201, $admin->send('POST', '/admin/deals', $second + ['starts_at' => $day(5), 'ends_at' => $day(6)] + $deal)['status']);
    same(201, $admin->send('POST', '/admin/deals', ['product_id' => makeProduct(), 'is_deal_of_day' => false] + $deal)['status']);
});
