<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Courier\CourierException;
use Gimt\Courier\Parcel;
use Gimt\Courier\Partners\Shadowfax;
use Gimt\Courier\State;
use Gimt\Courier\Tracking;
use Gimt\Security\Security;
use Gimt\Support\Settings;

require_once __DIR__ . '/integrations_fixtures.php';

const SF_TOKEN = 'good-0123456789abcdef';

$log = Config::storage('shadowfax.log');
$port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/courier_shadowfax_stub.php'], ['STUB_LOG' => $log]);
Config::override(['shadowfax.api' => "http://127.0.0.1:$port/api"]);

$with = static fn (string $token = SF_TOKEN, string $mode = 'live'): Shadowfax
    => new Shadowfax(['email' => '', 'pickup_id' => '', 'pickup_name' => '', 'pickup_pincode' => '', 'mode' => $mode], ['secret' => $token, 'webhook_token' => '']);
$shadowfax = $with();
$mode = static fn (string $mode): int => file_put_contents("$log.mode", $mode);
/** @return list<array> requests since the last call */
$requests = static function () use ($log): array {
    $all = is_file($log) ? array_map(static fn (string $line): array => json_decode($line, true), file($log)) : [];
    file_put_contents($log, '');
    return $all;
};
$paths = static fn (): array => array_map(static fn (array $request): string => "{$request['method']} {$request['path']}", $requests());
$state = static fn (): array => json_decode((string) @file_get_contents("$log.state"), true) ?? ['orders' => [], 'unused' => [], 'next' => 10000001];
/** Everything as on the first day. */
$reset = static function () use ($mode, $requests, $log): void {
    @unlink("$log.state");
    Db::exec('DELETE FROM courier_bookings');
    $mode('');
    $requests();
};
$sender = ['name' => 'GIMT Books', 'phone' => '9999999998', 'line1' => '24 Test Road', 'line2' => '', 'city' => 'New Delhi', 'state' => 'Delhi', 'pincode' => '110001'];
$customer = ['name' => 'Asha Rao', 'phone' => '9876543210', 'email' => 'asha@example.com', 'line1' => '12 Test Street', 'line2' => 'Near the school', 'city' => 'Bangalore', 'state' => 'Karnataka', 'pincode' => '560008'];
$parcel = static fn (array $values = [], array $to = [], array $from = []): Parcel => new Parcel(...$values + [
    'reference' => 'GIMT1001-1', 'orderedAt' => '2026-12-30 09:00:00', 'codAmount' => 0, 'value' => 119850, 'shipping' => 4900, 'discount' => 0,
    'items' => [
        ['name' => 'Indian Polity', 'sku' => 'BOOK-1', 'hsn' => '4901', 'qty' => 2, 'price' => 49925, 'tax_rate' => 0.0],
        ['name' => 'Blue pen', 'sku' => 'PEN-7', 'hsn' => null, 'qty' => 1, 'price' => 20000, 'tax_rate' => 18.0],
    ],
    'customer' => $to + $customer, 'sender' => $from + $sender, 'weightGrams' => 1500, 'lengthCm' => 25, 'breadthCm' => 20, 'heightCm' => 5,
]);
$order = makeOrder(userOf(signIn('customer')), [[makeProduct(), '100', 1, '0', null, null, '0']]);
/** A row of courier_bookings; the second value writes to it, as the shop does. */
$booking = static function (string $reference = 'GIMT1001-1', array $values = []) use ($order): array {
    $id = Db::insert('courier_bookings', $values + ['order_id' => $order, 'partner' => 'shadowfax', 'reference' => $reference, 'weight_grams' => 1500, 'length_cm' => 25, 'breadth_cm' => 20, 'height_cm' => 5]);
    return [$id, static function (array $values) use ($id): void { Db::update('courier_bookings', $values, ['id' => $id]); }];
};
$row = static fn (int $id): array => Db::one('SELECT * FROM courier_bookings WHERE id = ?', [$id]);
$kept = static fn (int $id): array => array_values(Db::one('SELECT awb, partner_order_id, courier_name, tracking_url, eta FROM courier_bookings WHERE id = ?', [$id]));
$fails = static function (string $kind, callable $call, bool $isUnclear = false): string {
    try {
        $call();
    } catch (CourierException $e) {
        same([$kind, $isUnclear], [$e->kind, $e->isUnclear], $e->getMessage());
        check(!str_contains($e->getMessage(), SF_TOKEN) && mb_strlen($e->getMessage()) <= 300, 'message: ' . $e->getMessage());
        return $e->getMessage();
    }
    throw new RuntimeException("expected $kind, nothing was thrown");
};
/** What tracking tells after these steps: each is a code, or a code with a remark. */
$travel = static function (array $steps, string $awb = 'SF10000001') use ($log, $state, $shadowfax): Tracking {
    $events = [];
    foreach ($steps as $n => $step) {
        [$code, $remark] = (array) $step + [1 => 'Remark'];
        $events[] = ['created' => sprintf('2026-12-31T%02d:30:00Z', $n), 'location' => 'BANGALORE HUB', 'status_id' => $code, 'status' => ucfirst($code), 'remarks' => $remark, 'awb_number' => $awb];
    }
    $all = $state();
    $all['orders'][$awb] = ['id' => 1, 'client_order_id' => $awb, 'awb_number' => $awb, 'status' => $code, 'status_display' => ucfirst($code), 'promised_delivery_date' => '2027-01-02T18:30:00Z', 'tracking_details' => $events];
    file_put_contents("$log.state", json_encode($all));
    return $shadowfax->track([$awb])[$awb];
};

test('the check only reads, and tells apart a wrong token, a sleeping account and a place without pickup', static function () use ($reset, $with, $requests): void {
    $reset();
    $with()->check();
    same('560008', $requests()[0]['query']['pincodes'], 'a place Shadowfax serves, as long as the shop has no address');
    $say = static function (string $pincode) use ($with): array {
        Settings::update(['dispatch' => ['name' => 'GIMT', 'phone' => '9999999998', 'line1' => 'Test Road', 'city' => 'New Delhi', 'state' => 'Delhi', 'pincode' => $pincode]]);
        return $with()->check();
    };
    $good = $say('110001');
    check($good['ok'] && str_contains($good['message'], 'Bookings are real'), $good['message']);
    [$request] = $requests();
    same(['GET', '/api/v1/clients/serviceability/', ['service' => 'seller_pickup', 'pincodes' => '110001'], 'Token ' . SF_TOKEN], [$request['method'], $request['path'], $request['query'], $request['headers']['authorization']]);
    $far = $say('400001');
    check($far['ok'] && str_contains($far['message'], 'does not collect parcels at PIN code 400001'), $far['message']);
    $say('110001');
    check(str_contains($with(mode: 'test')->check()['message'], 'test mode'), 'test mode');
    foreach (['wrong' => 'does not accept this token', 'good-inactive' => 'not activated yet'] as $token => $words) {
        $answer = $with($token)->check();
        check(!$answer['ok'] && str_contains($answer['message'], $words), $answer['message']);
    }
});

test('no answer is no verdict about the token', static function () use ($shadowfax, $mode): void {
    foreach (['down' => 'did not answer', 'busy' => 'slow down'] as $trouble => $words) {
        $mode($trouble);
        $answer = $shadowfax->check();
        check(!$answer['ok'] && str_contains($answer['message'], $words), $answer['message']);
    }
});

test('rates ask for all three parts of the way and for the price in kilograms', static function () use ($reset, $shadowfax, $parcel, $requests): void {
    $reset();
    same([['courier_id' => 'Regular', 'courier_name' => 'Shadowfax', 'price' => 8142, 'days' => null, 'note' => null]], $shadowfax->rates($parcel()));
    $sent = $requests();
    same([
        ['service' => 'seller_pickup', 'pincodes' => '110001'],
        ['service' => 'seller_delivery', 'pincodes' => '110001'],
        ['service' => 'customer_delivery', 'pincodes' => '560008'],
    ], array_column(array_slice($sent, 0, 3), 'query'));
    same(['origin_pincode' => 110001, 'destination_pincode' => 560008, 'service' => 'forward', 'weight' => 1.5], $sent[3]['body']);
});

test('Surface is offered where every part of the way has its Surface tier; only Regular has a price', static function () use ($reset, $shadowfax, $parcel, $paths): void {
    $reset();
    same([
        ['courier_id' => 'Regular', 'courier_name' => 'Shadowfax', 'price' => 16402, 'days' => null, 'note' => null],
        ['courier_id' => 'Surface', 'courier_name' => 'Shadowfax Surface', 'price' => null, 'days' => null, 'note' => 'Shadowfax named no price.'],
    ], $shadowfax->rates($parcel(['weightGrams' => 3000], from: ['pincode' => '560008'])));
    $paths();
    same(['Surface'], array_column($shadowfax->rates($parcel(to: ['pincode' => '781001'], from: ['pincode' => '560008'])), 'courier_id'));
    same(3, count($paths()));
});

test('a customer out of reach means no courier; a shop out of reach is said', static function () use ($reset, $shadowfax, $parcel, $fails, $paths): void {
    $reset();
    foreach (['999999', '122001', '781001'] as $pincode) {
        same([], $shadowfax->rates($parcel(to: ['pincode' => $pincode])), $pincode);
    }
    check(!in_array('POST /api/v1/clients/rate_calculator/', $paths(), true), 'no price for a parcel nobody takes');
    foreach (['400001', '122001'] as $pincode) { // no pickup; no way back
        check(str_contains($fails('refused', static fn () => $shadowfax->rates($parcel(from: ['pincode' => $pincode]))), "PIN code $pincode"), $pincode);
    }
});

test('without a price the parcel can still be sent', static function () use ($reset, $with, $shadowfax, $parcel, $mode): void {
    $reset();
    $named = static fn (Shadowfax $partner, array $to = []): array => array_map(static fn (array $rate): array => [$rate['price'], $rate['note']], $partner->rates($parcel(to: $to)));
    $none = [[null, 'Shadowfax named no price.']];
    same($none, $named($with('good-postpaid')));
    same($none, $named($shadowfax, ['pincode' => '744101']));
    $mode('no rates');
    same($none, $named($shadowfax));
});

test('a paid order: the exact request, and what is kept', static function () use ($reset, $shadowfax, $parcel, $booking, $kept, $requests): void {
    $reset();
    [$id, $save] = $booking();
    $shadowfax->book($parcel(), 'Regular', $save);
    [$number, $order] = $requests();
    same(['POST', '/api/v3/clients/generate_marketplace_awb/', ['count' => 1]], [$number['method'], $number['path'], $number['body']]);
    same(['POST', '/api/v3/clients/orders/', 'Token ' . SF_TOKEN], [$order['method'], $order['path'], $order['headers']['authorization']]);
    $shop = ['name' => 'GIMT Books', 'contact' => '9999999998', 'address_line_1' => '24 Test Road', 'city' => 'New Delhi', 'pincode' => 110001];
    same([
        'order_details' => ['client_order_id' => 'GIMT1001-1', 'product_value' => 1198.5, 'total_amount' => 1247.5, 'payment_mode' => 'prepaid', 'cod_amount' => 0, 'actual_weight' => 1500, 'order_service' => 'Regular', 'awb_number' => 'SF10000001'],
        'customer_details' => ['name' => 'Asha Rao', 'contact' => '9876543210', 'address_line_1' => '12 Test Street, Near the school', 'city' => 'Bangalore', 'pincode' => 560008, 'state' => 'Karnataka'],
        'pickup_details' => ['pickup_type' => 'seller'] + $shop,
        'return_details' => ['return_type' => 'seller'] + $shop,
        'product_details' => [
            ['sku_name' => 'Indian Polity', 'sku_id' => 'BOOK-1', 'price' => 499.25, 'additional_details' => ['quantity' => 2], 'hsn_code' => '4901'],
            ['sku_name' => 'Blue pen', 'sku_id' => 'PEN-7', 'price' => 200, 'additional_details' => ['quantity' => 1]],
        ],
    ], $order['body']);
    same(['SF10000001', '123456', 'Shadowfax', 'https://tracker.shadowfax.in/#/awb/SF10000001', '2027-01-03'], $kept($id));
});

test('cash on delivery: the courier collects the whole amount; without a choice Shadowfax decides the service', static function () use ($reset, $shadowfax, $parcel, $booking, $requests): void {
    $reset();
    $shadowfax->book($parcel(['codAmount' => 128750, 'shipping' => 8900]), null, $booking()[1]);
    $details = $requests()[1]['body']['order_details'];
    same(['cod', 1287.5, 1287.5, 1198.5, false], [$details['payment_mode'], $details['cod_amount'], $details['total_amount'], $details['product_value'], isset($details['order_service'])]);
});

test('what is too long is refused before anything is sent', static function () use ($reset, $shadowfax, $parcel, $booking, $fails, $requests): void {
    $reset();
    $save = $booking()[1];
    same('The name of the customer is too long for Shadowfax: 100 characters at most.', $fails('refused', static fn () => $shadowfax->book($parcel(to: ['name' => str_repeat('é', 101)]), null, $save)));
    same('The city of your dispatch address is too long for Shadowfax: 50 characters at most.', $fails('refused', static fn () => $shadowfax->book($parcel(from: ['city' => str_repeat('a', 51)]), null, $save)));
    same([], $requests());
    $shadowfax->book($parcel(to: ['name' => str_repeat('é', 100)]), null, $save);
});

test('the AWB is stored before the parcel is booked, under a lock, and no number is used twice', static function () use ($reset, $shadowfax, $parcel, $booking, $row, $requests): void {
    $reset();
    $booking('OTHER-1', ['awb' => 'SF10000001']); // got its number a moment ago and is not booked yet
    $booking('OTHER-2', ['awb' => 'sf10000002']);
    [$id, $save] = $booking();
    $seen = [];
    $shadowfax->book($parcel(), null, static function (array $values) use ($save, $requests, &$seen): void {
        $seen[] = [$values['awb'], Security::isLocked('shadowfax-awb'), array_column($requests(), 'path')];
        $save($values);
    });
    $numbers = '/api/v3/clients/generate_marketplace_awb/';
    same([['SF10000003', true, [$numbers, $numbers]], ['SF10000003', false, ['/api/v3/clients/orders/']]], $seen);
    same('SF10000003', $row($id)['awb']);
});

test('an empty wallet and a sleeping account are matters of the account, and the number is free again', static function () use ($reset, $shadowfax, $with, $parcel, $booking, $row, $mode, $fails): void {
    $reset();
    [$id, $save] = $booking();
    $mode('wallet');
    check(str_contains($fails('account', static fn () => $shadowfax->book($parcel(), null, $save)), 'wallet is too low'), 'wallet');
    same(null, $row($id)['awb']);
    $mode('kyc');
    check(str_contains($fails('account', static fn () => $shadowfax->book($parcel(), null, $save)), 'pending business KYC'), 'order limit');
    $mode('');
    $fails('account', static fn () => $with('good-inactive')->book($parcel(), null, $save));
    $fails('account', static fn () => $with('wrong')->book($parcel(), null, $save));
    $shadowfax->book($parcel(), null, $save);
    same('SF10000001', $row($id)['awb']);
});

test('a "no" inside HTTP 200 is a no, in their words and without the token', static function () use ($reset, $shadowfax, $parcel, $booking, $row, $state, $mode, $fails): void {
    $reset();
    [$id, $save] = $booking();
    same('Shadowfax refused this: Invalid Drop Pincode. Drop pincode 999999 is not serviceable', $fails('refused', static fn () => $shadowfax->book($parcel(to: ['pincode' => '999999']), null, $save)));
    same([null, []], [$row($id)['awb'], $state()['orders']]);
    $mode('echo');
    same('Shadowfax refused this: client_order_id: Not valid for Token …. pincode: Invalid Pincode 12345', $fails('refused', static fn () => $shadowfax->labelUrl(['awb' => 'SF1'])));
});

test('too many requests, and trouble before the booking: nothing was booked', static function () use ($reset, $shadowfax, $parcel, $booking, $row, $mode, $fails, $paths): void {
    $reset();
    [$id, $save] = $booking();
    foreach (['busy', 'down'] as $trouble) {
        $mode($trouble);
        $fails('temporary', static fn () => $shadowfax->book($parcel(), null, $save));
        same([['POST /api/v3/clients/generate_marketplace_awb/'], null], [$paths(), $row($id)['awb']], $trouble);
    }
});

test('booked, but the answer got lost: unclear, and found again by its number', static function () use ($reset, $shadowfax, $parcel, $booking, $row, $kept, $mode, $fails, $paths): void {
    $reset();
    foreach (['line cut' => 'CUT-1', 'page' => 'PAGE-1', 'no number' => 'NUMBER-1'] as $trouble => $reference) {
        [$id, $save] = $booking($reference);
        $mode($trouble);
        $fails('temporary', static fn () => $shadowfax->book($parcel(['reference' => $reference]), null, $save), isUnclear: true);
        $awb = $row($id)['awb'];
        check($awb !== null && $row($id)['tracking_url'] === null, "$trouble: only the number is known");
        $mode('');
        $paths();
        same(true, $shadowfax->recover($row($id), $save), $trouble);
        same(["GET /api/v4/clients/orders/$awb/track/"], $paths());
        same([$awb, '123456', 'Shadowfax', "https://tracker.shadowfax.in/#/awb/$awb", '2027-01-03'], $kept($id));
    }
});

test('not booked and no answer: certainly not booked, once Shadowfax has said so', static function () use ($reset, $shadowfax, $parcel, $booking, $row, $mode, $fails): void {
    $reset();
    [$id, $save] = $booking();
    $mode('booking down');
    $fails('temporary', static fn () => $shadowfax->book($parcel(), null, $save), isUnclear: true);
    same('SF10000001', $row($id)['awb']);
    $mode('down');
    $fails('temporary', static fn () => $shadowfax->recover($row($id), $save));
    same('SF10000001', $row($id)['awb']);
    $mode('');
    same([false, null], [$shadowfax->recover($row($id), $save), $row($id)['awb']]);
    same(false, $shadowfax->recover($row($id), $save)); // stopped before it had a number
});

test('a number that belongs to another order is no booking of this one', static function () use ($reset, $shadowfax, $parcel, $booking, $row): void {
    $reset();
    [$id, $save] = $booking();
    $shadowfax->book($parcel(), null, $save);
    same([false, null], [$shadowfax->recover(['reference' => 'GIMT1002-1'] + $row($id), $save), $row($id)['awb']]);
});

test('"already created" with our own number is success, with another one it is not', static function () use ($reset, $shadowfax, $parcel, $booking, $row, $mode, $fails, $state): void {
    $reset();
    [$id, $save] = $booking();
    $mode('twice');
    $shadowfax->book($parcel(), null, $save);
    same(['SF10000001', 'https://tracker.shadowfax.in/#/awb/SF10000001', 1], [$row($id)['awb'], $row($id)['tracking_url'], count($state()['orders'])]);
    $mode('');
    [$other, $save] = $booking('GIMT1001-2');
    check(str_contains($fails('refused', static fn () => $shadowfax->book($parcel(), null, $save)), 'already created with AWB : SF10000001'), 'names the number');
    same(null, $row($other)['awb']);
});

test('the label is asked for each time and only given before the pickup', static function () use ($reset, $shadowfax, $travel, $requests, $fails): void {
    $reset();
    $travel(['ofp']);
    $requests();
    $old = ['awb' => 'SF10000001', 'label_url' => 'https://storage.googleapis.com/old.pdf'];
    same('https://storage.googleapis.com/example-labels/SF10000001_label.pdf', $shadowfax->labelUrl($old));
    same(['/api/client/generate_label/', ['awb_number' => 'SF10000001', 'file_type' => 'pdf']], array_values(array_intersect_key($requests()[0], ['path' => 1, 'body' => 1])));
    $travel(['picked'], 'SF10000002');
    check(str_contains($fails('refused', static fn () => $shadowfax->labelUrl(['awb' => 'SF10000002'])), 'picked/cancelled'), 'too late');
    same([true, true, false, false, false], array_map($shadowfax->isLabelHost(...), ['storage.googleapis.com', 'Files.shadowfax.in', 'shadowfax.in.example.com', 'evilshadowfax.in', '127.0.0.1']));
});

test('cancelling is done before the pickup, asked for after it, and refused at the end', static function () use ($reset, $shadowfax, $travel, $requests, $fails): void {
    $reset();
    $travel(['ofp']);
    $requests();
    same(['is_done' => true, 'note' => null], $shadowfax->cancel(['awb' => 'SF10000001']));
    same(['/api/v3/clients/orders/cancel/', ['request_id' => 'SF10000001', 'cancel_remarks' => 'Cancelled by the shop']], array_values(array_intersect_key($requests()[0], ['path' => 1, 'body' => 1])));
    $travel(['picked', 'recd_at_fwd_hub'], 'SF10000002');
    $late = $shadowfax->cancel(['awb' => 'SF10000002']);
    check(!$late['is_done'] && str_contains($late['note'], 'comes back'), 'on its way');
    $travel(['picked', 'delivered'], 'SF10000003');
    check(str_contains($fails('refused', static fn () => $shadowfax->cancel(['awb' => 'SF10000003'])), 'terminal status'), 'delivered');
    $fails('refused', static fn () => $shadowfax->cancel(['awb' => 'SF999']));
});

test('tracking asks for many at once; numbers nobody knows are missing', static function () use ($reset, $shadowfax, $travel, $requests): void {
    $reset();
    $travel(['picked']);
    $travel(['picked', 'delivered'], 'SF10000002');
    $requests();
    $found = $shadowfax->track([3 => 'SF10000001', 5 => 'SF404', 7 => 'SF10000002']);
    same(['SF10000001' => State::PickedUp, 'SF10000002' => State::Delivered], array_map(static fn (Tracking $t): ?State => $t->state, $found));
    same([['path' => '/api/v4/clients/bulk_track/', 'body' => ['awb_numbers' => ['SF10000001', 'SF404', 'SF10000002']]]], array_map(static fn (array $r): array => array_intersect_key($r, ['path' => 1, 'body' => 1]), $requests()));
    same([], $shadowfax->track(['SF404']));
});

test('a journey: Indian time, their words, no phone numbers', static function () use ($reset, $travel): void {
    $reset();
    $tracking = $travel(['ofp', ['picked', 'Item picked up'], ['ofd', "<i>Rider</i> Ravi +91 98765-43210\nor 09876543210, order 2026-12-31 10:30"]]);
    same([State::OutForDelivery, 'ofd', 'Ofd: Rider Ravi … or …, order 2026-12-31 10:30', null, '2027-01-03', 'https://tracker.shadowfax.in/#/awb/SF10000001'], [$tracking->state, $tracking->code, $tracking->text, $tracking->warning, $tracking->eta, $tracking->trackingUrl]);
    same([[State::Booked, '2026-12-31 06:00:00'], [State::PickedUp, '2026-12-31 07:00:00'], [State::OutForDelivery, '2026-12-31 08:00:00']], array_map(static fn (array $e): array => [$e['state'], $e['at']], $tracking->events));
    same(['code' => 'picked', 'text' => 'Picked: Item picked up', 'location' => 'BANGALORE HUB', 'at' => '2026-12-31 07:00:00', 'state' => State::PickedUp], $tracking->events[1]);
});

test('every code of the fact sheet has its state', static function () use ($reset, $travel): void {
    $reset();
    $states = [
        'new' => State::Booked, 'assigned_for_pickup' => State::Booked, 'assigned_for_seller_pickup' => State::Booked, 'ofp' => State::Booked,
        'seller_initiated_delay' => null, 'seller_not_contactable' => null, 'pickup_not_attempted' => null, 'pickup_on_hold' => null, 'qc_failed' => null,
        'picked' => State::PickedUp, 'received_from_client_warehouse' => State::PickedUp,
    ];
    $later = [
        'recd_at_rev_hub' => State::InTransit, 'recd_at_fwd_hub' => State::InTransit, 'recd_at_fwd_dc' => State::InTransit, 'pending_inscan' => null, 'pincode_updated' => null, 'ewb_on_hold' => null,
        'assigned_for_delivery' => State::InTransit, 'ofd' => State::OutForDelivery, 'arrived_customer_doorstep' => State::OutForDelivery, 'delivered' => State::Delivered, 'partially_delivered' => null,
        'cid' => State::Failed, 'nc' => State::Failed, 'na' => State::Failed, 'on_hold' => State::Failed, 'reopen_ndr' => State::InTransit,
        'rts' => State::ComingBack, 'rts_in_process' => State::ComingBack, 'rts_nd' => State::ComingBack, 'rts_d' => State::Returned,
        'rto' => State::ComingBack, 'rto_nd' => State::ComingBack, 'rto_d' => State::Returned, 'cancelled_by_customer' => State::ComingBack, 'lost' => State::Lost,
    ];
    foreach ([[], ['picked']] as $isCollected => $before) {
        foreach ($isCollected ? $later : $states as $code => $expected) {
            same($expected, $travel([...$before, $code])->state, $code);
        }
    }
});

test('before the pickup the same codes mean that the pickup failed, and staff are told', static function () use ($reset, $travel): void {
    $reset();
    foreach (['cid', 'nc', 'na', 'on_hold'] as $code) {
        $tracking = $travel(['ofp', [$code, 'Shop was closed']]);
        same([null, 'The pickup failed: ' . ucfirst($code) . ': Shop was closed. Keep the parcel ready.'], [$tracking->state, $tracking->warning]);
        same(null, $tracking->events[1]['state']);
    }
    check(str_contains($travel(['seller_not_contactable'])->warning, 'could not reach your shop'), 'nobody answered the phone');
    same(State::Cancelled, $travel(['ofp', 'cancelled_by_customer'])->state);
    same([State::ComingBack, true], [($back = $travel(['picked', 'rts_nd']))->state, str_contains($back->warning, 'hand the parcel back')]);
    same(null, $travel(['picked', 'nc'])->warning);
});

test('a code nobody has explained changes nothing and is written down', static function () use ($reset, $travel): void {
    $reset();
    $tracking = $travel(['picked', 'gone_to_mars']);
    same([null, 'gone_to_mars', null], [$tracking->state, $tracking->code, $tracking->warning]);
    $logged = implode('', array_map(file_get_contents(...), glob(Config::storage('logs/app-*.log'))));
    check(str_contains($logged, 'gone_to_mars') && !str_contains($logged, 'pending_inscan') && !str_contains($logged, SF_TOKEN), 'log');
});

test('missing fields do no harm, and long texts fit', static function () use ($reset, $shadowfax, $travel, $state, $log): void {
    $reset();
    same(300, mb_strlen($travel(['picked', ['ofd', str_repeat('é ', 200)]])->text));
    $all = $state();
    $all['orders'] = ['SF1' => ['awb_number' => 'SF1', 'status' => 'ofd', 'tracking_details' => null], 'SF2' => ['awb_number' => ['?'], 'status' => []], 'SF3' => 'text'];
    file_put_contents("$log.state", json_encode($all));
    $found = $shadowfax->track(['SF1', 'SF2', 'SF3']);
    same([['SF1'], State::OutForDelivery, 'ofd', null, []], [array_keys($found), $found['SF1']->state, $found['SF1']->text, $found['SF1']->eta, $found['SF1']->events]);
});

test('a webhook gives its AWB; tests and broken ones give none', static function () use ($shadowfax): void {
    same('SF1234567890', $shadowfax->awbOf(['awb_number' => 'SF1234567890', 'order_id' => 'GIMT1001-1', 'event' => 'ofd', 'type' => 'FWD']));
    same(array_fill(0, 7, null), array_map($shadowfax->awbOf(...), [[], ['awb_number' => null], ['awb_number' => ''], ['awb_number' => ['SF1']], ['awb_number' => "\xff"], ['awb_number' => "SF1' OR 1"], ['awb_number' => str_repeat('A', 26)]]));
});

test('test and live mode have their own address; the pickup needs no request', static function () use ($reset, $with, $shadowfax, $requests, $port): void {
    $reset();
    $address = static fn (string $mode): string => (new ReflectionMethod(Shadowfax::class, 'api'))->invoke($with(mode: $mode));
    Config::override(['shadowfax.api' => '']);
    same(['https://dale.shadowfax.in/api', 'https://dale.staging.shadowfax.in/api', 'https://dale.staging.shadowfax.in/api'], array_map($address, ['live', 'test', '']));
    Config::override(['shadowfax.api' => "http://127.0.0.1:$port/api"]);
    same([false, true, true], array_map(static fn (string $mode): bool => $with(mode: $mode)->isTest(), ['live', 'test', '']));
    same([[], null], [$shadowfax->pickups(), $shadowfax->requestPickup(['awb' => 'SF1'], null, static fn () => null)]);
    check(str_contains($shadowfax->requestPickup(['awb' => 'SF1'], '2027-01-02', static fn () => null), 'plans the pickup by itself'), 'a wish for a day');
    same([], $requests());
});
