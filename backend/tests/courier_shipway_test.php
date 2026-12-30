<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Courier\CourierException;
use Gimt\Courier\Parcel;
use Gimt\Courier\Partners\Shipway;
use Gimt\Courier\Partners\ShipwayCodes;
use Gimt\Courier\State;

require_once __DIR__ . '/integrations_fixtures.php';

const LICENCE_KEY = 'LICENCE-KEY-1';

$log = Config::storage('shipway.log');
$port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/courier_shipway_stub.php'], ['STUB_LOG' => $log]);
Config::override(['shipway.api' => "http://127.0.0.1:$port"]);

$with = static fn (string $key = LICENCE_KEY, string $warehouse = '6430'): Shipway
    => new Shipway(['email' => 'owner@example.com', 'pickup_id' => $warehouse, 'pickup_name' => 'Main warehouse', 'pickup_pincode' => '122001', 'mode' => ''], ['secret' => $key, 'webhook_token' => '']);
$shipway = $with();
$mode = static fn (string $mode): int => file_put_contents("$log.mode", $mode);
/** @return list<array> requests since the last call */
$requests = static function () use ($log): array {
    $all = is_file($log) ? array_map(static fn (string $line): array => json_decode($line, true), file($log)) : [];
    file_put_contents($log, '');
    return $all;
};
$paths = static fn (): array => array_map(static fn (array $request): string => "{$request['method']} {$request['path']}", $requests());
$orders = static fn (): array => json_decode((string) @file_get_contents("$log.orders"), true) ?? [];
/** Everything as on the first day. */
$reset = static function (string $wrong = '') use ($mode, $requests, $log): void {
    @unlink("$log.orders");
    $mode($wrong);
    $requests();
};
$customer = ['name' => 'Asha Rani Rao', 'phone' => '9876543210', 'email' => 'asha@example.com', 'line1' => '#12, Test Street', 'line2' => 'Near the school', 'city' => 'Bengaluru', 'state' => 'Karnataka', 'pincode' => '560008'];
$sender = ['name' => 'GIMT Books', 'phone' => '9999999998', 'line1' => '24 Test Road', 'line2' => '', 'city' => 'Gurgaon', 'state' => 'Haryana', 'pincode' => '122001'];
$parcel = static fn (array $values = [], array $to = []): Parcel => new Parcel(...$values + [
    'reference' => 'GIMT1001-1', 'orderedAt' => '2026-12-30 09:00:00', 'codAmount' => 0, 'value' => 109850, 'shipping' => 4900, 'discount' => 10000, // value is after the discount, as OrderParcel makes it
    'items' => [
        ['name' => 'Indian Polity', 'sku' => 'BOOK-1', 'hsn' => '4901', 'qty' => 2, 'price' => 49925, 'tax_rate' => 0.0],
        ['name' => 'Blue pen', 'sku' => 'PEN-7', 'hsn' => null, 'qty' => 1, 'price' => 20000, 'tax_rate' => 18.0],
    ],
    'customer' => $to + $customer, 'sender' => $sender, 'weightGrams' => 550, 'lengthCm' => 25, 'breadthCm' => 20, 'heightCm' => 5,
]);
$cash = static fn (string $reference = 'GIMT1002-1'): Parcel => $parcel(['reference' => $reference, 'codAmount' => 114750]);
/** Runs $call with a $save that remembers, and returns what the shop has then in its row of courier_bookings. */
$kept = static function (callable $call, array $row = []): array {
    $call(static function (array $values) use (&$row): void { $row = $values + $row; });
    return $row;
};
/** Books and returns the row, without the requests of the booking in the log. */
$booked = static function (Parcel $parcel, ?string $courierId = '3411') use ($shipway, $kept, $requests): array {
    $row = $kept(static fn (Closure $save) => $shipway->book($parcel, $courierId, $save), ['reference' => $parcel->reference, 'cod_amount' => (string) ($parcel->codAmount / 100), 'courier_id' => $courierId, 'label_url' => null]);
    $requests();
    return $row;
};
$fails = static function (string $kind, callable $call, bool $isUnclear = false): string {
    try {
        $call();
    } catch (CourierException $e) {
        same([$kind, $isUnclear], [$e->kind, $e->isUnclear], $e->getMessage());
        check(!str_contains($e->getMessage(), LICENCE_KEY) && mb_strlen($e->getMessage()) <= 300, 'message: ' . $e->getMessage());
        return $e->getMessage();
    }
    throw new RuntimeException("expected $kind, nothing was thrown");
};
$never = static function (array $values): never {
    throw new RuntimeException('saved ' . json_encode($values));
};
/** What track() says about one parcel in this state. */
$tracked = static function (array $details, string $awb = '1333110020164') use ($shipway, $log): Gimt\Courier\Tracking {
    file_put_contents("$log.tracks", json_encode([$awb => $details]));
    return $shipway->track([$awb])[$awb];
};

test('check: right key, wrong key, no pickup address, no answer', static function () use ($shipway, $with, $reset, $requests, $mode): void {
    $reset();
    same(['ok' => true, 'message' => 'Shipway accepts this licence key.'], $shipway->check());
    $request = $requests()[0];
    same(['GET', '/getwarehouses', 'Basic ' . base64_encode('owner@example.com:' . LICENCE_KEY)], [$request['method'], $request['path'], $request['auth']]);
    $wrong = $with('WRONG-KEY-22')->check();
    check(!$wrong['ok'] && str_contains($wrong['message'], 'does not accept') && !str_contains($wrong['message'], 'WRONG-KEY-22'), $wrong['message']);
    $mode('no_warehouses');
    $empty = $shipway->check();
    check($empty['ok'] && str_contains($empty['message'], 'no pickup address yet'), $empty['message']);
    foreach (['down', 'broken', 'busy', 'forbidden'] as $trouble) {
        $mode($trouble);
        same(false, $shipway->check()['ok'], $trouble);
    }
});

test('reading: rights, too many requests and outages are told apart, and the key stays out of the message', static function () use ($shipway, $reset, $fails, $mode): void {
    $reset('forbidden');
    check(str_contains($fails('account', $shipway->pickups(...)), 'API access is switched off for …'), 'their words');
    foreach (['down', 'broken', 'busy'] as $trouble) {
        $mode($trouble);
        $fails('temporary', $shipway->pickups(...));
    }
    try {
        $shipway->pickups();
    } catch (CourierException $e) {
        same(120, $e->retryAfter);
    }
});

test('pickup addresses', static function () use ($shipway, $reset): void {
    $reset();
    same([
        ['id' => '6430', 'name' => 'Main warehouse', 'address' => 'Spaze Tech Park, 10 Floor, Gurgaon, HR', 'pincode' => '122001', 'is_default' => true],
        ['id' => '6431', 'name' => 'Second warehouse', 'address' => 'Spaze Tech Park, Gurgaon, HR', 'pincode' => '122001', 'is_default' => false],
    ], $shipway->pickups());
    $reset('no_warehouses');
    same([], $shipway->pickups(), 'a text instead of a list');
});

test('rates: only couriers in both lists, cheapest first, kilograms and prepaid or cod', static function () use ($shipway, $reset, $requests, $parcel, $cash): void {
    $reset();
    same([
        ['courier_id' => '7449', 'courier_name' => 'Shipway Delhivery Surface (0.5kg)', 'price' => 4620, 'days' => null, 'note' => 'Estimate without GST. If the parcel comes back: ₹50 more.'],
        ['courier_id' => '3411', 'courier_name' => 'Ecom Express (0.5kg)', 'price' => 6100, 'days' => null, 'note' => 'Estimate without GST. If the parcel comes back: ₹50 more.'],
        ['courier_id' => '7377', 'courier_name' => 'Shipway Bluedart Express (0.5kg)', 'price' => 8250, 'days' => null, 'note' => 'Estimate without GST. If the parcel comes back: ₹50 more.'],
    ], $shipway->rates($parcel()));
    [$served, $prices] = $requests();
    same(['/pincodeserviceable', ['pincode' => '560008', 'payment_type' => 'P']], [$served['path'], $served['query']]);
    same(['/getshipwaycarrierrates', ['fromPincode' => '122001', 'toPincode' => '560008', 'paymentType' => 'prepaid', 'length' => '25', 'breadth' => '20', 'height' => '5', 'weight' => '0.55']], [$prices['path'], $prices['query']]);

    $rates = $shipway->rates($cash());
    same(['7449', '3411'], array_column($rates, 'courier_id'), 'Bluedart takes no cash here');
    check(str_contains($rates[0]['note'], 'cash fee'), $rates[0]['note']);
    [$served, $prices] = $requests();
    same(['C', 'cod', '1148'], [$served['query']['payment_type'], $prices['query']['paymentType'], $prices['query']['cummulativePrice']]);
});

test('rates: nobody delivers there, and no prices', static function () use ($shipway, $reset, $paths, $parcel, $fails, $mode): void {
    $reset();
    same([], $shipway->rates($parcel(to: ['pincode' => '797001'])));
    same(['GET /pincodeserviceable'], $paths(), 'no question about prices then');
    $mode('no_prices');
    same([], $shipway->rates($parcel()));
    $mode('prices_fail');
    check(str_contains($fails('temporary', static fn () => $shipway->rates($parcel())), 'Rate card is not active'), 'their words');
});

test('booking a paid parcel: the exact request, and what the shop keeps', static function () use ($shipway, $reset, $requests, $parcel, $kept): void {
    $reset();
    same(
        ['awb' => '1333110020164', 'courier_id' => '3411', 'label_url' => 'https://app.shipway.com/shipping_labels/1333110020164_thermal.pdf'],
        $kept(static fn (Closure $save) => $shipway->book($parcel(), '3411', $save)),
    );
    $all = $requests();
    same(1, count($all));
    same(['POST', '/v2orders'], [$all[0]['method'], $all[0]['path']]);
    $person = static fn (string $kind): array => [
        "{$kind}_firstname" => 'Asha Rani', "{$kind}_lastname" => 'Rao', "{$kind}_address" => '#12, Test Street', "{$kind}_address2" => 'Near the school', "{$kind}_city" => 'Bengaluru', "{$kind}_state" => 'Karnataka',
        "{$kind}_country" => 'India', "{$kind}_zipcode" => '560008', "{$kind}_phone" => '9876543210',
    ];
    same([
        'order_id' => 'GIMT1001-1', 'warehouse_id' => '6430', 'return_warehouse_id' => '6430',
        'products' => [
            ['product' => 'Indian Polity', 'price' => '499.25', 'product_code' => 'BOOK-1', 'hsn_code' => '4901', 'product_quantity' => '2', 'discount' => '0', 'tax_rate' => '0', 'tax_title' => 'IGST'],
            ['product' => 'Blue pen', 'price' => '200.00', 'product_code' => 'PEN-7', 'hsn_code' => '', 'product_quantity' => '1', 'discount' => '0', 'tax_rate' => '18', 'tax_title' => 'IGST'],
        ],
        'discount' => '100.00', 'shipping' => '49.00', 'order_total' => '1147.50', 'gift_card_amt' => '0', 'taxes' => '0', 'payment_type' => 'P', 'email' => 'asha@example.com',
        'order_weight' => '550', 'box_length' => '25', 'box_breadth' => '20', 'box_height' => '5', 'order_date' => '2026-12-30 09:00:00', 'carrier_id' => 3411,
    ] + $person('billing') + $person('shipping'), $all[0]['body']);
});

test('booking a cash parcel: the total is what the courier collects', static function () use ($shipway, $reset, $requests, $parcel): void {
    $reset();
    $shipway->book($parcel(['codAmount' => 99900, 'reference' => 'GIMT1002-1'], ['state' => 'haryana']), '3411', static fn (array $values): null => null);
    $body = $requests()[0]['body'];
    same(['C', '999.00', '49.00', '100.00', 'SGST'], [$body['payment_type'], $body['order_total'], $body['shipping'], $body['discount'], $body['products'][0]['tax_title']]);
});

test('booking without a chosen courier: Shipway takes one and the shop learns its name', static function () use ($shipway, $reset, $requests, $parcel, $kept): void {
    $reset();
    $row = $kept(static fn (Closure $save) => $shipway->book($parcel(), null, $save));
    same(['1333110020164', '7449', 'Shipway Delhivery'], [$row['awb'], $row['courier_id'], $row['courier_name']]);
    check(!array_key_exists('carrier_id', $requests()[0]['body']), 'no courier in the request');
    $reset('no_carriers');
    $row = $kept(static fn (Closure $save) => $shipway->book($parcel(), null, $save));
    same(['1333110020164', '7449', false], [$row['awb'], $row['courier_id'], isset($row['courier_name'])], 'booked all the same');
});

test('names and addresses: signs Shipway does not take, one name, long texts', static function () use ($shipway, $reset, $requests, $parcel, $fails, $never): void {
    $reset();
    $shipway->book($parcel(to: ['name' => 'Asha', 'line1' => "Flat 4/B – “Sai”\n Towers | 2nd floor", 'line2' => '', 'city' => 'Sector-5 Noida', 'state' => 'Jammu & Kashmir']), '3411', static fn (array $values): null => null);
    $body = $requests()[0]['body'];
    same(['Asha', '', 'Flat 4/B - "Sai" Towers 2nd floor', '', 'Sector Noida', 'Jammu Kashmir'], array_map(static fn (string $field): string => $body["shipping_$field"], ['firstname', 'lastname', 'address', 'address2', 'city', 'state']));
    foreach (['name' => [str_repeat('a', 101), 'name of the customer'], 'line1' => [str_repeat('b', 301), 'first line of the address'], 'line2' => [str_repeat('c', 301), 'second line of the address']] as $field => [$text, $what]) {
        $message = $fails('refused', static fn () => $shipway->book($parcel(to: [$field => $text]), '3411', $never));
        check(str_contains($message, "The $what is too long"), $message);
    }
    same([], $requests(), 'nothing is sent then');
});

test('a booking Shipway refuses: every form of "no", and the stored order is taken away again', static function () use ($shipway, $with, $reset, $paths, $orders, $parcel, $fails, $never, $mode): void {
    foreach ([
        'wallet' => ['account', 'wallet is too low'],
        'unserved' => ['refused', 'pincode is not serviceable (560008) …'], // a list of texts, and one of them is the key
        'no_reason' => ['refused', 'did not book this parcel.'],
        'no_awb_response' => ['refused', 'did not book this parcel.'],
        'text_with_error,no_reason' => ['refused', 'No courier could be assigned'],
    ] as $wrong => [$kind, $words]) {
        $reset($wrong);
        $message = $fails($kind, static fn () => $shipway->book($parcel(), '3411', $never));
        check(str_contains($message, $words) && !str_contains($message, 'added successfully') && !str_contains($message, 'still in the Shipway panel'), "$wrong: $message");
        same([['POST /v2orders', 'POST /Cancelorders/'], 'X'], [$paths(), $orders()['GIMT1001-1']['status']], $wrong);
    }
    $reset('wallet,stuck');
    check(str_contains($fails('account', static fn () => $shipway->book($parcel(), '3411', $never)), 'GIMT1001-1 is still in the Shipway panel'), 'staff have to remove it');

    foreach (['status_flag' => 'Carrier is not active', '' => 'warehouse_id not exists., return_warehouse_id not exists.'] as $wrong => $words) {
        $reset($wrong);
        $message = $fails('refused', static fn () => $with(warehouse: $wrong === '' ? '99' : '6430')->book($parcel(), '3411', $never));
        check(str_contains($message, $words), $message);
        same(['POST /v2orders'], $paths(), 'nothing was stored');
    }
});

test('a number Shipway already has is never booked or cancelled', static function () use ($shipway, $reset, $paths, $orders, $parcel, $booked, $fails, $never): void {
    $reset();
    $booked($parcel());
    check(str_contains($fails('refused', static fn () => $shipway->book($parcel(), '3411', $never)), 'already has a parcel with the number GIMT1001-1'), 'message');
    same([['POST /v2orders'], 'A'], [$paths(), $orders()['GIMT1001-1']['status']]);
});

test('a booking without a usable answer is unclear, and nothing is repeated or cancelled', static function () use ($shipway, $reset, $paths, $parcel, $fails, $never): void {
    foreach (['hang_up', 'late_error', 'lost', 'stored', 'down', 'broken', 'in_progress', 'text_with_awb', 'empty_awb'] as $wrong) {
        $reset($wrong);
        $fails('temporary', static fn () => $shipway->book($parcel(), '3411', $never), isUnclear: true);
        same(['POST /v2orders'], $paths(), $wrong);
    }
    $reset('busy');
    $fails('temporary', static fn () => $shipway->book($parcel(), '3411', $never)); // it was not even looked at
    $reset('forbidden');
    $fails('account', static fn () => $shipway->book($parcel(), '3411', $never));
});

test('recover: it was booked', static function () use ($shipway, $reset, $requests, $parcel, $kept, $booked, $fails, $never, $mode): void {
    $reset();
    $booked($parcel(['reference' => 'GIMT1001-11']));
    $booked($parcel(['reference' => 'GIMT1001-12'])); // the search finds these, too
    foreach ([['3411', []], [null, ['courier_id' => '3411', 'courier_name' => 'Ecom Express']]] as $n => [$courierId, $learnt]) {
        $reference = 'GIMT1001-' . ($n === 0 ? '1' : '2');
        $mode('hang_up');
        $fails('temporary', static fn () => $shipway->book($parcel(['reference' => $reference]), '3411', $never), isUnclear: true);
        $mode('');
        $requests();
        $isBooked = null;
        $row = $kept(static function (Closure $save) use ($shipway, $reference, $courierId, &$isBooked): void {
            $isBooked = $shipway->recover(['reference' => $reference, 'courier_id' => $courierId], $save);
        });
        same([true, $learnt + ['awb' => (string) (1333110020166 + $n)]], [$isBooked, $row]);
        same(['/getorders', ['orderid' => $reference]], [($all = $requests())[0]['path'], $all[0]['query']]);
    }
    $mode('hang_up');
    $fails('temporary', static fn () => $shipway->book($parcel(['reference' => 'GIMT1003-1']), '3411', $never), isUnclear: true);
    $mode('no_carriers');
    $row = $kept(static fn (Closure $save) => $shipway->recover(['reference' => 'GIMT1003-1', 'courier_id' => null], $save));
    same(['courier_name' => 'Ecom Express', 'awb' => '1333110020168'], $row, 'at least the name');
});

test('recover: it was not booked, or nobody knows', static function () use ($shipway, $reset, $paths, $orders, $parcel, $booked, $fails, $never, $mode): void {
    $booking = ['reference' => 'GIMT1001-1', 'courier_id' => '3411'];
    $reset();
    $booked($parcel(['reference' => 'GIMT1001-10']));
    same(false, $shipway->recover($booking, $never), 'only a longer number is there');
    same(['GET /getorders'], $paths());

    $reset('stored');
    $fails('temporary', static fn () => $shipway->book($parcel(), '3411', $never), isUnclear: true);
    $mode('stuck');
    $fails('temporary', static fn () => $shipway->recover($booking, $never), isUnclear: true);
    $mode('down');
    $fails('temporary', static fn () => $shipway->recover($booking, $never));
    $mode('');
    $paths();
    same(false, $shipway->recover($booking, $never), 'the order without a number is taken away');
    same([['GET /getorders', 'POST /Cancelorders/'], 'X'], [$paths(), $orders()['GIMT1001-1']['status']]);
    same(false, $shipway->recover($booking, $never), 'it stays so');
});

test('pickup: manifest first, then one courier and one kind of payment', static function () use ($shipway, $reset, $requests, $paths, $orders, $cash, $booked, $kept): void {
    $reset();
    $row = $booked($cash());
    $note = 'none';
    $saved = $kept(static function (Closure $save) use ($shipway, $row, &$note): void { $note = $shipway->requestPickup($row, '2026-12-31', $save); });
    same([null, ['pickup_at' => '2026-12-31 14:00:00']], [$note, $saved]);
    [$look, $manifest, $pickup] = $requests();
    same(['/getorders', '/Createmanifest/', '/createpickup/'], [$look['path'], $manifest['path'], $pickup['path']]);
    same(['order_ids' => ['GIMT1002-1']], $manifest['body']);
    same([
        'pickup_date' => '2026-12-31', 'pickup_time' => '14:00', 'office_close_time' => '18:00', 'package_count' => '1', 'carrier_id' => '3411',
        'warehouse_id' => '6430', 'return_warehouse_id' => '6430', 'payment_type' => 'C', 'order_ids' => ['GIMT1002-1'],
    ], $pickup['body']);
    same('E', $orders()['GIMT1002-1']['status']);

    $saved = $kept(static fn (Closure $save) => $shipway->requestPickup($row, null, $save));
    same(['GET /getorders', 'POST /createpickup/'], $paths(), 'no second manifest');
    check(in_array(substr($saved['pickup_at'], 0, 10), [date('Y-m-d'), date('Y-m-d', time() + 86400)], true), 'today or tomorrow');
});

test('pickup: anything but a clear yes is a note that names the place to look at', static function () use ($shipway, $reset, $paths, $parcel, $booked, $never, $fails, $mode): void {
    foreach (['no_pickup', 'no_pickup,old_manifest'] as $wrong) {
        $reset();
        $row = $booked($parcel());
        $mode($wrong);
        $note = $shipway->requestPickup($row, '2026-12-31', $never);
        check(str_contains($note, 'did not confirm the pickup of manifest 5732701.') && str_contains($note, 'Pickup & Manifest') && str_contains($note, 'Order Ids may be not match') && mb_strlen($note) <= 300, $note);
    }
    check(str_contains($shipway->requestPickup($row, '2026-12-31', $never), 'did not confirm the pickup. '), 'the manifest was made before');
    $paths();
    $note = $shipway->requestPickup(['reference' => 'GIMT9-1'] + $row, '2026-12-31', $never);
    check(str_contains($note, 'no manifest') && str_contains($note, 'Order ids not found') && mb_strlen($note) <= 300, $note);
    same(['GET /getorders', 'POST /Createmanifest/'], $paths());
    check(str_contains($shipway->requestPickup(['courier_id' => null] + $row, null, $never), 'which courier'), 'no courier');
    same([], $paths());
    $mode('down');
    $fails('temporary', static fn () => $shipway->requestPickup($row, null, $never));
});

test('label: only the stored address, and a missing one is no failure', static function () use ($shipway, $reset, $paths, $parcel, $booked): void {
    $reset();
    $row = $booked($parcel());
    same('https://app.shipway.com/shipping_labels/1333110020164_thermal.pdf', $shipway->labelUrl($row));
    $reset('no_label');
    $row = $booked($parcel());
    same(['1333110020164', null], [$row['awb'], $shipway->labelUrl($row)]);
    same([], $paths(), 'nobody is asked');
    same([true, true, false, false, false], array_map($shipway->isLabelHost(...), ['app.shipway.com', 'Labels.Shipway.COM', 'shipway.com.evil.example', 'evilshipway.com', '127.0.0.1']));
});

test('cancel: done only when the AWB is named, and the order goes too', static function () use ($shipway, $reset, $requests, $paths, $orders, $parcel, $booked, $fails, $mode): void {
    $reset();
    $row = $booked($parcel());
    foreach (['moving' => 'Please select processing', 'moving,half_cancel' => '0 out of 1'] as $wrong => $words) {
        $mode($wrong);
        check(str_contains($fails('refused', static fn () => $shipway->cancel($row)), $words), $wrong);
        same(['POST /Cancel/', 'GET /getorders'], $paths(), 'it still has its number');
    }
    $mode('');
    $result = $shipway->cancel($row);
    check($result['is_done'] && str_contains($result['note'], 'Do not hand this parcel over'), 'note');
    [$cancel, $remove] = $requests();
    same([['awb_number' => ['1333110020164']], '/Cancelorders/', ['order_ids' => ['GIMT1001-1']], 'X'], [$cancel['body'], $remove['path'], $remove['body'], $orders()['GIMT1001-1']['status']]);
    $mode('down');
    $fails('temporary', static fn () => $shipway->cancel($row));

    $reset('');
    $row = $booked($parcel());
    $mode('cancel_lost');
    $fails('temporary', static fn () => $shipway->cancel($row));
    $mode('');
    same([true, 'X'], [$shipway->cancel($row)['is_done'], $orders()['GIMT1001-1']['status']], 'the first try has done it, so the second is refused');
});

test('tracking: numbers, unknown parcels, scans, times, phone numbers and the page for customers', static function () use ($shipway, $reset, $requests, $log): void {
    $reset();
    file_put_contents("$log.tracks", json_encode([
        '366193892564' => [
            'shipment_status' => 'INT',
            'shipment_details' => [['courier_id' => '19339', 'courier_name' => 'Shipway Amazon Shipping Surface (0.5kg)', 'current_status' => 'Dispatched']],
            'track_url' => 'https://storename.shipway.com/t/366193892564',
            'shipment_track_activities' => [
                ['date' => '2026-12-30 15:03:46', 'activity' => 'In Transit, call <b>+91-98765 43210</b> before 2026-12-31 18:00', 'location' => 'Gurgaon'],
                ['date' => '2026-12-30 10:00:00', 'activity' => 'PICKED UP', 'location' => ''],
                ['date' => '', 'activity' => 'without a time', 'location' => ''],
                ['date' => '0000-00-00 00:00:00', 'activity' => 'Delivered', 'location' => ''],
            ],
        ],
        'SF2418719271SIW' => ['shipment_status' => 'SCH', 'track_url' => 'https://storename.shipway.com.evil.example/t/1', 'tracking_history' => [['status' => 'Shipment Booked', 'timestamp' => '2026-12-29 09:00:00', 'location' => 'Delhi', 'remarks' => '']]],
        '0045612378' => ['shipment_status' => 'DEL', 'track_url' => 'http://storename.shipway.com/t/1'],
        '98765432109876543210' => ['shipment_status' => 'OFD'],
    ]));
    $found = $shipway->track(['366193892564', 'SF2418719271SIW', '0045612378', '98765432109876543210', '366193892560']);
    same('/tracking?awb_numbers=366193892564,SF2418719271SIW,0045612378,98765432109876543210,366193892560&tracking_history=1', $requests()[0]['address']);
    same(['366193892564', 'SF2418719271SIW', '0045612378', '98765432109876543210'], array_map(strval(...), array_keys($found)), 'the last one is unknown');

    $first = $found['366193892564'];
    same([State::InTransit, 'INT', 'In Transit, call … before 2026-12-31 18:00', null, 'https://storename.shipway.com/t/366193892564'], [$first->state, $first->code, $first->text, $first->warning, $first->trackingUrl]);
    same([
        ['code' => '', 'text' => 'In Transit, call … before 2026-12-31 18:00', 'location' => 'Gurgaon', 'at' => '2026-12-30 15:03:46', 'state' => null],
        ['code' => '', 'text' => 'PICKED UP', 'location' => '', 'at' => '2026-12-30 10:00:00', 'state' => State::PickedUp],
    ], $first->events);
    $second = $found['SF2418719271SIW'];
    same([State::Booked, 'Shipment Booked', null, 'Delhi', State::Booked], [$second->state, $second->text, $second->trackingUrl, $second->events[0]['location'], $second->events[0]['state']]);
    same([State::Delivered, 'Delivered', null, []], [$found['0045612378']->state, $found['0045612378']->text, $found['0045612378']->trackingUrl, $found['0045612378']->events]);
});

test('tracking: every code of the fact sheet', static function (): void {
    foreach ([
        [State::Booked, 'SCH AWB_ASSIGNED LABEL_GENERATED SHIPMENT_BOOKED MANIFEST_GENERATED FULFILLED READY_FOR_PICKUP PICKUP_GENERATED PICKUP_QUEUED PICKUP_RESCHEDULED OFP OUT_FOR_PICKUP PKF PICKUP_EXCEPTION PICKUP_ERROR RPF PCAN SHPFR0 SHPFR25 SHPRF18'],
        [State::PickedUp, 'PKP PICKED_UP'],
        [State::InTransit, 'INT IN_TRANSIT SHIPPED RAD REACHED_AT_DESTINATION_HUB MISROUTED'],
        [State::OutForDelivery, 'OOD OUT_FOR_DELIVERY OFD'],
        [State::Delivered, 'DEL DELIVERED del'],
        [State::Failed, 'UND UNDELIVERED NDR 22 23 24 25 CRTA CNA PNR ODA DEX DRE FDR CROV SHNDR1 SHNDR22'],
        [State::ComingBack, 'RTO RTO_INITIATED RTO_ACKNOWLEDGED RTO_LOCKED RTO_IN_TRANSIT RTO_OFD RTOUND RTO_NDR RTONDR1 RTONDR21'],
        [State::Returned, 'RTD RTO_DELIVERED'],
        [State::Cancelled, 'CAN CANCELED CANCELLED'],
        [State::Lost, 'LOST DMG DAMAGED DESTROYED DISPOSED_OFF'],
        [null, '0 NFI NFIDS CANCELLATION_REQUESTED NWI DNB SMD ONH HOLD OTH ROTH'],
    ] as [$state, $codes]) {
        foreach (explode(' ', $codes) as $code) {
            same($state, ShipwayCodes::state($code), $code);
            check(ShipwayCodes::isKnown($code), "$code is known");
        }
    }
    foreach ([
        'Shipment Booked' => State::Booked, 'Pickup Failed' => State::Booked, 'In Transit' => State::InTransit, 'SHIPMENT ARRIVED AT DESTINATION HUB - KOLKATA' => State::InTransit, 'Delivered' => State::Delivered,
        'Canceled' => State::Cancelled, 'RTO Delivered' => State::Returned, 'RTO Undelivered' => State::ComingBack, 'SHIPMENT RTO LOCK' => State::ComingBack, 'SHIPMENT INVOICED' => null, 'PreTransit' => null,
        'Not delivered' => null, 'RDEL' => null, 'XYZ' => null, '' => null,
    ] as $words => $state) {
        same($state, ShipwayCodes::state($words), $words);
    }
});

test('tracking: warnings in plain words, and an unknown code changes nothing', static function () use ($reset, $tracked): void {
    $reset();
    foreach ([
        'SHPFR3' => [State::Booked, 'The pickup failed: the parcel was not ready.'],
        'SHPRF18' => [State::Booked, 'The pickup failed: the shop was closed.'],
        'SHPFR25' => [State::Booked, 'The pickup failed: the courier did not come.'],
        'SHNDR6' => [State::Failed, 'The delivery failed: the customer refused the parcel.'],
        'SHNDR22' => [State::Failed, 'The delivery failed: the order looks doubtful.'],
        'SHNDR77' => [State::Failed, 'The delivery failed: reason 77.'],
        'CNA' => [State::Failed, 'The delivery failed: nobody was there.'],
        'RTONDR5' => [State::ComingBack, 'The courier could not hand the parcel back to your shop: the shop refused it.'],
        'RTONDR21' => [State::ComingBack, 'The courier could not hand the parcel back to your shop: the courier does not serve the address of the shop.'],
        'NWI' => [null, 'The courier reports a delay: problem in the network of the courier.'],
    ] as $code => [$state, $warning]) {
        $tracking = $tracked(['shipment_status' => $code]);
        same([$state, $warning, $warning], [$tracking->state, $tracking->warning, $tracking->text], $code);
    }
    foreach (['PKF' => 'pickup failed', 'PCAN' => 'pickup was cancelled', 'RTOUND' => 'hand the parcel back', 'DMG' => 'damaged', 'CANCELLATION_REQUESTED' => 'Do not hand it over', 'MISROUTED' => 'wrong way'] as $code => $words) {
        check(str_contains((string) $tracked(['shipment_status' => $code])->warning, $words), $code);
    }
    foreach (['INT', 'DEL', 'RTO', 'RTD', 'UND', 'NFI'] as $code) {
        same(null, $tracked(['shipment_status' => $code])->warning, $code);
    }
    $unknown = $tracked(['shipment_status' => 'MOON_LANDING', 'shipment_track_activities' => [['date' => '2026-12-30 15:03:46', 'activity' => 'Landed on the moon', 'location' => '']]]);
    same([null, 'MOON_LANDING', 'Landed on the moon', null], [$unknown->state, $unknown->code, $unknown->text, $unknown->warning]);
    check(str_contains(implode('', array_map(file_get_contents(...), glob(Config::storage('logs/app-*.log')))), 'MOON_LANDING'), 'written down for later');
});

test('tracking: an answer that is no list is a failure, not "unknown parcel"', static function () use ($shipway, $reset, $fails): void {
    foreach (['not_tracked', 'down', 'broken'] as $wrong) {
        $reset($wrong);
        $fails('temporary', static fn () => $shipway->track(['366193892564']));
    }
});

test('webhook: the AWB of a real, a dummy and a broken message', static function () use ($shipway): void {
    same('12345678901234', $shipway->awbOf(['store_code' => '1', 'awbno' => '12345678901234', 'current_status' => 'DEL', 'api_input' => ['awbno' => '99999999999999']]));
    same('SF2418719271SIW', $shipway->awbOf(['api_input' => ['awbno' => 'SF2418719271SIW']]));
    same('366193892564', $shipway->awbOf(['awbno' => 366193892564]));
    foreach ([[], ['awbno' => ''], ['awbno' => 'dummy_awb'], ['awbno' => ['1234567']], ['awbno' => null, 'api_input' => 'text'], ['awbno' => "123456' OR 1"], ['test' => true], ['awbno' => 3.6e30]] as $payload) {
        same(null, $shipway->awbOf($payload), json_encode($payload));
    }
});

test('no test system, no address of its own for customers', static function () use ($shipway): void {
    same([false, null], [$shipway->isTest(), $shipway->trackingUrl('1333110020164')]);
});
