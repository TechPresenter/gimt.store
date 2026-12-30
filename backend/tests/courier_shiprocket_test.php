<?php
declare(strict_types=1);

use Gimt\Core\Config;
use Gimt\Core\FileCache;
use Gimt\Courier\CourierException;
use Gimt\Courier\Parcel;
use Gimt\Courier\Partners\Shiprocket;
use Gimt\Courier\State;
use Gimt\Courier\Tracking;

require_once __DIR__ . '/integrations_fixtures.php';

const SR_EMAIL = 'api-user@example.com';
const SR_PASSWORD = 'Right-Password-77';
const SR_AWB = '321055701515';

$log = Config::storage('shiprocket.log');
$port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/courier_shiprocket_stub.php'], ['STUB_LOG' => $log]);
Config::override(['shiprocket.api' => "http://127.0.0.1:$port"]);

$partner = static fn (string $password = SR_PASSWORD, array $config = []): Shiprocket => new Shiprocket(
    $config + ['email' => SR_EMAIL, 'pickup_id' => 'Main Store', 'pickup_name' => 'Main Store', 'pickup_pincode' => '122003', 'mode' => ''],
    ['secret' => $password, 'webhook_token' => ''],
);
$mode = static fn (array $modes): int => file_put_contents("$log.mode", json_encode($modes));
/** A new company that knows nobody, and a shop that has never logged in. */
$reset = static function (array $modes = []) use ($log, $mode): void {
    FileCache::flush('shiprocket');
    @unlink("$log.state");
    file_put_contents($log, '');
    $mode($modes);
};
/** @return list<array> requests since the last call, without the logins */
$requests = static function () use ($log): array {
    $all = array_map(static fn (string $line): array => json_decode($line, true), file($log));
    file_put_contents($log, '');
    return array_values(array_filter($all, static fn (array $request): bool => $request['call'] !== 'POST /auth/login'));
};
$logins = static fn (): int => substr_count(file_get_contents($log), '"POST \/auth\/login"');
/** Changes what the stub remembers about its first order. */
$atPartner = static function (array $changes) use ($log): void {
    $state = json_decode(file_get_contents("$log.state"), true);
    $key = array_key_first($state['orders']);
    $state['orders'][$key] = $changes + $state['orders'][$key];
    file_put_contents("$log.state", json_encode($state));
};

function parcel(array $changes = [], array $customer = []): Parcel
{
    return new Parcel(...$changes + [
        'reference' => 'GIMT1001-1', 'orderedAt' => '2026-12-30 11:30:45', 'codAmount' => 0, 'value' => 99850, 'shipping' => 4900, 'discount' => 0,
        'items' => [['name' => 'Indian Polity', 'sku' => 'BOOK-1', 'hsn' => '4901', 'qty' => 2, 'price' => 49925, 'tax_rate' => 0.0]],
        'customer' => $customer + ['name' => 'Meera Sharma', 'phone' => '9876543211', 'email' => 'meera@example.com', 'line1' => '7, Hill Road', 'line2' => 'Flat 3', 'city' => 'Mumbai', 'state' => 'Maharashtra', 'pincode' => '400050'],
        'sender' => ['name' => 'GIMT.Store', 'phone' => '9876543216', 'line1' => '42, Sector 18', 'line2' => '', 'city' => 'Gurgaon', 'state' => 'Haryana', 'pincode' => '122003'],
        'weightGrams' => 505, 'lengthCm' => 25, 'breadthCm' => 20, 'heightCm' => 5,
    ]);
}

/** Books and returns everything that was saved, in the order it came, as a row of courier_bookings. */
function booked(Shiprocket $partner, Parcel $parcel, ?string $courierId = '43', ?array &$steps = null): array
{
    $steps = [];
    $partner->book($parcel, $courierId, static function (array $columns) use (&$steps): void { $steps[] = $columns; });
    return array_merge(...$steps) + ['reference' => $parcel->reference];
}

/** The body must throw a CourierException of this kind; returns it. */
function refused(string $kind, callable $body, bool $isUnclear = false): CourierException
{
    try {
        $body();
    } catch (CourierException $e) {
        same([$kind, $isUnclear], [$e->kind, $e->isUnclear], $e->getMessage());
        check(mb_strlen($e->getMessage()) <= 300 && !str_contains($e->getMessage(), SR_PASSWORD) && !str_contains($e->getMessage(), 'eyJ'), "message: {$e->getMessage()}");
        return $e;
    }
    throw new RuntimeException("expected $kind, nothing was thrown");
}

/** @return array{bool, array} was it booked, and what was saved */
function recovered(Shiprocket $partner, array $booking): array
{
    $saved = [];
    $isBooked = $partner->recover($booking + ['reference' => 'GIMT1001-1', 'partner_order_id' => null, 'partner_shipment_id' => null], static function (array $columns) use (&$saved): void { $saved = $columns + $saved; });
    return [$isBooked, $saved];
}

test('the check reads the wallet, tries every module and changes nothing', static function () use ($partner, $reset, $requests, $mode): void {
    $reset();
    same(['ok' => true, 'message' => 'Shiprocket accepts this login. The wallet holds ₹1,520.40.'], $partner()->check());
    $asked = $requests();
    same(['GET'], array_values(array_unique(array_map(static fn (array $r): string => strtok($r['call'], ' '), $asked))));
    same(5, count($asked));
    $mode(['wallet' => '-20.50']);
    check(str_contains($partner()->check()['message'], 'wallet is empty (-₹20.50)'), 'an empty wallet is named');
    $mode(['all' => 'down']);
    same(false, $partner()->check()['ok']);
    $mode([]);
    $missing = $partner('limited')->check();
    same([false, true], [$missing['ok'], str_contains($missing['message'], 'may not use Courier, Settings.')]);
});

test('a wrong password is tried once, not in a loop', static function () use ($partner, $reset, $logins): void {
    $reset();
    $first = $partner('wrong')->check();
    same([false, 1], [$first['ok'], $logins()]);
    check(str_contains($first['message'], 'API user'), $first['message']);
    same($first, $partner('wrong')->check());
    refused('account', static fn () => $partner('wrong')->rates(parcel()));
    refused('account', static fn () => $partner('wrong')->book(parcel(), '43', static fn () => null));
    same(1, $logins());
    same(true, $partner()->check()['ok'], 'another password is tried at once');
    check(str_contains($partner('inactive')->check()['message'], 'not active'), 'a switched-off user');
    $partner('wrong-2')->check();
    $partner('wrong-3')->check();
    check(str_contains($partner('wrong-4')->check()['message'], 'half an hour'), 'a closed login');
    check(str_contains($partner(config: ['email' => 'no address'])->check()['message'], 'does not accept'), 'a badly written address');
});

test('the token is kept encrypted and renewed once when it was ended early', static function () use ($partner, $reset, $requests, $logins, $mode): void {
    $reset();
    $partner()->pickups();
    $partner()->pickups();
    same(1, $logins());
    $files = implode('', array_map(file_get_contents(...), glob(Config::storage('cache/*/shiprocket/*'))));
    check($files !== '' && !str_contains($files, 'token-1') && !str_contains($files, SR_PASSWORD), 'the token can be read in the cache');
    $requests();
    $mode(['revoked' => 1]);
    same(2, count($partner()->pickups()));
    same(1, $logins());
    same(['Bearer eyJhbGciOiJIUzI1NiJ9.token-1', 'Bearer eyJhbGciOiJIUzI1NiJ9.token-2'], array_column($requests(), 'auth'));
    $mode(['revoked' => 99]);
    refused('account', static fn () => $partner()->pickups());
    same([1, 2], [$logins(), count($requests())]);
});

test('pickup addresses are named by their nickname', static function () use ($partner, $reset, $requests, $mode): void {
    $reset();
    same([
        ['id' => 'Godown', 'name' => 'Godown', 'address' => '42, Sector 18, Gurgaon (phone not confirmed at Shiprocket)', 'pincode' => '122004', 'is_default' => false],
        ['id' => 'Main Store', 'name' => 'Main Store', 'address' => '42, Sector 18, Near City Park, Gurgaon', 'pincode' => '122003', 'is_default' => true],
    ], $partner()->pickups());
    same(['isActive' => '1'], $requests()[0]['query']);
    $mode(['pickups' => 'none']);
    same([], $partner()->pickups());
});

test('couriers and prices, cheapest first', static function () use ($partner, $reset, $requests, $mode): void {
    $reset();
    same([
        ['courier_id' => '43', 'courier_name' => 'Delhivery Surface', 'price' => 5400, 'days' => 4, 'note' => 'Recommended by Shiprocket · ₹54 more if it comes back'],
        ['courier_id' => '10', 'courier_name' => 'Xpressbees Air', 'price' => 9150, 'days' => 2, 'note' => null],
    ], $partner()->rates(parcel()));
    $partner()->rates(parcel(['codAmount' => 104750]));
    [$paid, $cash] = $requests();
    same(['GET /courier/serviceability/', ['pickup_postcode' => '122003', 'delivery_postcode' => '400050', 'weight' => '0.505', 'cod' => '0', 'declared_value' => '998.50', 'length' => '25', 'breadth' => '20', 'height' => '5']], [$paid['call'], $paid['query']]);
    same('1', $cash['query']['cod']);
    $mode(['rates' => 'none']);
    same([], $partner()->rates(parcel()), 'nobody delivers there');
    $mode(['rates' => 'invalid']);
    check(str_contains(refused('refused', static fn () => $partner()->rates(parcel()))->getMessage(), 'Invalid Delivery Pincode'), 'their words are shown');
});

test('a paid parcel is booked in two saved steps', static function () use ($partner, $reset, $requests): void {
    $reset();
    booked($partner(), parcel(), '43', $steps);
    same([
        ['partner_order_id' => '16161616', 'partner_shipment_id' => '15151515'],
        ['awb' => SR_AWB, 'tracking_url' => 'https://shiprocket.co/tracking/' . SR_AWB, 'courier_id' => '43', 'courier_name' => 'Delhivery Surface'],
    ], $steps);
    [$create, $assign] = $requests();
    same(['POST /orders/create/adhoc', [
        'order_id' => 'GIMT1001-1', 'order_date' => '2026-12-30 11:30', 'pickup_location' => 'Main Store', 'payment_method' => 'Prepaid', 'sub_total' => 998.5,
        'billing_customer_name' => 'Meera Sharma', 'billing_last_name' => '', 'billing_address' => '7, Hill Road', 'billing_address_2' => 'Flat 3', 'billing_city' => 'Mumbai',
        'billing_state' => 'Maharashtra', 'billing_country' => 'India', 'billing_pincode' => '400050', 'billing_email' => 'meera@example.com', 'billing_phone' => '9876543211', 'shipping_is_billing' => true, 'shipping_email' => 'meera@example.com',
        'order_items' => [['name' => 'Indian Polity', 'sku' => 'BOOK-1', 'units' => 2, 'selling_price' => 499.25, 'tax' => 0, 'hsn' => '4901']],
        'length' => 25, 'breadth' => 20, 'height' => 5, 'weight' => 0.505, 'verbose' => true,
    ]], [$create['call'], $create['body']]);
    same(['POST /courier/assign/awb', ['shipment_id' => 15151515, 'is_return' => 0, 'courier_id' => 43]], [$assign['call'], $assign['body']]);
});

test('cash on delivery asks for everything the customer owes, once', static function () use ($partner, $reset, $requests): void {
    $reset(['assign' => 'with_pickup']);
    $saved = booked($partner(), parcel(['codAmount' => 104750]), null);
    same('2026-12-30 14:00:00', $saved['pickup_at'], 'this courier has booked the pickup by itself');
    [$create, $show, $assign] = $requests();
    same('GET /orders/show/16161616', $show['call'], 'the amount is compared before the AWB costs money');
    same(['COD', 1047.5], [$create['body']['payment_method'], $create['body']['sub_total']]);
    same([], array_values(preg_grep('/charge|discount|^cod/', array_keys($create['body']))), 'fields that would be added to the amount');
    same(['shipment_id' => 15151515, 'is_return' => 0], $assign['body'], 'the partner chooses the courier');

    foreach (['higher' => 'refused', 'down' => 'temporary'] as $case => $kind) {
        $reset(['total' => $case]);
        $e = refused($kind, static fn () => booked($partner(), parcel(['codAmount' => 104750])));
        same(['POST /orders/create/adhoc', 'GET /orders/show/16161616', 'POST /orders/cancel'], array_column($requests(), 'call'));
        check($case === 'down' || str_contains($e->getMessage(), 'has to pay ₹1,047.50, but Shiprocket would collect ₹1,096.50'), $e->getMessage());
    }
});

test('what Shiprocket cannot take is refused before anything is sent', static function () use ($partner, $reset, $requests, $logins): void {
    $reset();
    foreach ([
        'has 192 characters' => ['line1' => str_repeat('a', 150), 'line2' => str_repeat('b', 41)],
        'too short' => ['line1' => '7', 'line2' => ''],
        'city has 31 characters' => ['city' => str_repeat('c', 31)],
        'The address of the customer' => ['line1' => 'मकान 7, गांधी रोड'],
        'The name of the customer' => ['name' => 'मीरा शर्मा'],
        'no letters' => ['name' => '12345'],
        '10 digits' => ['phone' => '9999999999'],
        'real phone number' => ['phone' => '+919876543211'],
    ] as $words => $customer) {
        $message = refused('refused', static fn () => $partner()->book(parcel(customer: $customer), '43', static fn () => throw new LogicException('saved')))->getMessage();
        check(str_contains($message, $words), "$words: $message");
    }
    same([0, []], [$logins(), $requests()]);
});

test('names, addresses and goods are written the way Shiprocket takes them', static function () use ($partner, $reset, $requests): void {
    $reset();
    $item = static fn (string $name, string $sku, int $qty, int $price, ?string $hsn = null): array => ['name' => $name, 'sku' => $sku, 'hsn' => $hsn, 'qty' => $qty, 'price' => $price, 'tax_rate' => 12.0];
    booked($partner(), parcel(
        ['items' => [
            $item('Teacher’s <b>Guide</b> शिक्षक', 'A-1', 1, 10000, '49 01'), $item('Teacher’s Guide', 'A-1', 3, 20000), $item('सामान्य ज्ञान', '77', 1, 5000), $item(str_repeat('Long ', 60), 'X' . str_repeat('9', 50), 1, 100), $item('Pen', '', 1, 1000),
        ]],
        ['name' => "Md. Arif (Principal), D’Souza", 'line1' => "Flat 7 –\n“Shanti”", 'line2' => ''],
    ));
    $body = $requests()[0]['body'];
    same(["Md. Arif Principal D'Souza", 'Flat 7 - "Shanti"', ''], [$body['billing_customer_name'], $body['billing_address'], $body['billing_address_2']]);
    same([["Teacher's Guide", 'A-1', 4, 175], ['77', '77', 1, 50], [200, str_repeat('9', 50), 1, 1], ['Pen', 'ITEM-5', 1, 10]], array_map(static fn (array $i): array => [strlen($i['name']) > 100 ? strlen($i['name']) : $i['name'], $i['sku'], $i['units'], $i['selling_price']], $body['order_items']));
    same([], array_column($body['order_items'], 'hsn'));
});

test('an account that chooses the courier by itself is not asked to pay twice', static function () use ($partner, $reset, $requests): void {
    $reset(['create' => 'auto']);
    $saved = booked($partner(), parcel(), '43');
    same([SR_AWB, '10', 'Xpressbees Air', true, null], [$saved['awb'], $saved['courier_id'], $saved['courier_name'], array_key_exists('charge', $saved), $saved['charge']], 'the price of the chosen courier no longer counts');
    same(['POST /orders/create/adhoc'], array_column($requests(), 'call'));
    $reset(['create' => 'auto_failed']); // code 400, but the order exists
    same([SR_AWB, '43'], [($saved = booked($partner(), parcel()))['awb'], $saved['courier_id']]);
    same(['POST /orders/create/adhoc', 'POST /courier/assign/awb'], array_column($requests(), 'call'));
});

test('an empty wallet is told in plain words and leaves no order behind', static function () use ($partner, $reset, $requests): void {
    foreach (['wallet', 'wallet_500'] as $case) {
        $reset(['assign' => $case]);
        check(str_contains(refused('account', static fn () => booked($partner(), parcel()))->getMessage(), 'Recharge it'), $case);
        $last = $requests()[2];
        same(['POST /orders/cancel', ['ids' => [16161616]]], [$last['call'], $last['body']]);
    }
});

test('a courier that refuses the parcel', static function () use ($partner, $reset, $requests): void {
    $reset(['assign' => 'refused']);
    same('Shiprocket refuses this: Pincode is not serviceable for this courier.', refused('refused', static fn () => booked($partner(), parcel()))->getMessage());
    $reset(['assign' => 'not_served', 'cancel' => 'down']);
    check(str_ends_with(refused('refused', static fn () => booked($partner(), parcel()))->getMessage(), 'Please cancel order 16161616 in the Shiprocket panel.'), 'an order that stays behind is named');
    $reset(['create' => 'no_shipment']);
    refused('refused', static fn () => booked($partner(), parcel()));
    same(['POST /orders/create/adhoc', 'POST /orders/cancel'], array_column($requests(), 'call'));
});

test('an order that Shiprocket does not take', static function () use ($partner, $reset, $requests, $mode): void {
    $reset();
    $e = refused('account', static fn () => booked($partner(config: ['pickup_id' => 'Old Shop']), parcel()));
    check(str_contains($e->getMessage(), '"Old Shop"'), $e->getMessage());
    same('Shiprocket refuses this: The billing pincode is invalid. The billing email must be a valid email address.', refused('refused', static fn () => booked($partner(), parcel(customer: ['pincode' => '999999', 'email' => 'none'])))->getMessage(), 'every reason, not only the first');
    same('Shiprocket refuses this: Customer city is invalid. Customer Address is invalid.', refused('refused', static fn () => booked($partner(), parcel(customer: ['email' => 'listed@example.com'])))->getMessage(), 'a list inside the text');
    same(3, count($requests()));
    $mode(['all' => 'unpaid']);
    refused('account', static fn () => booked($partner(), parcel()));
    $mode(['all' => 'busy']);
    same(45, refused('temporary', static fn () => booked($partner(), parcel()))->retryAfter);
});

test('no usable answer to a new order: unclear, then looked up by our number', static function () use ($partner, $reset, $requests, $mode): void {
    foreach (['lost', 'broken'] as $case) {
        $reset(['create' => $case]);
        refused('temporary', static fn () => booked($partner(), parcel()), isUnclear: true);
        same(1, count($requests()), 'sent once');
        // The order is there without a courier: it is taken back, so nobody can send it from the panel.
        same([false, ['partner_order_id' => '16161616', 'partner_shipment_id' => '15151515']], recovered($partner(), []));
        same([['GET /orders', ['search' => 'GIMT1001-1']], ['GET /shipments/15151515', []], ['POST /orders/cancel', []]], array_map(static fn (array $r): array => [$r['call'], $r['query']], $requests()));
    }
    $reset(['create' => 'down']);
    refused('temporary', static fn () => booked($partner(), parcel()), isUnclear: true);
    same([false, []], recovered($partner(), []));

    $reset();
    booked($partner(), parcel(['reference' => 'GIMT1001-10'])); // begins with the same signs
    same([false, []], recovered($partner(), []));
    same(true, recovered($partner(), ['reference' => 'GIMT1001-10'])[0]);
    $mode(['search' => 'strange']);
    refused('temporary', static fn () => recovered($partner(), []));
});

test('no usable answer to the choice of a courier: the shipment tells', static function () use ($partner, $reset, $requests, $mode): void {
    $booking = ['partner_order_id' => '16161616', 'partner_shipment_id' => '15151515'];
    $reset(['assign' => 'lost']);
    refused('temporary', static fn () => booked($partner(), parcel()), isUnclear: true);
    $requests();
    same([true, ['awb' => SR_AWB, 'tracking_url' => 'https://shiprocket.co/tracking/' . SR_AWB, 'courier_name' => 'Delhivery Surface']], recovered($partner(), $booking));
    same(['GET /shipments/15151515'], array_column($requests(), 'call'), 'recover() never assigns');

    $reset(['assign' => 'courier_down']);
    refused('temporary', static fn () => booked($partner(), parcel()), isUnclear: true);
    $mode(['shipment' => 'down']);
    refused('temporary', static fn () => recovered($partner(), $booking));
    $mode(['cancel' => 'down']);
    refused('temporary', static fn () => recovered($partner(), $booking));
    $mode([]);
    same([false, []], recovered($partner(), $booking));
});

test('an AWB that comes later is waited for and never asked for again', static function () use ($partner, $reset, $requests): void {
    foreach (['working', 'already'] as $case) {
        $reset(['assign' => $case]);
        same(SR_AWB, booked($partner(), parcel())['awb'], $case);
        same(['POST /orders/create/adhoc', 'POST /courier/assign/awb', 'GET /shipments/15151515'], array_column($requests(), 'call'));
    }
    $reset(['assign' => 'late']);
    refused('temporary', static fn () => booked($partner(), parcel()), isUnclear: true);
    same(true, recovered($partner(), ['partner_order_id' => '16161616', 'partner_shipment_id' => '15151515'])[0]);
    $reset(['assign' => 'already_untrue']);
    refused('temporary', static fn () => booked($partner(), parcel()), isUnclear: true);
    same(['POST /orders/create/adhoc', 'POST /courier/assign/awb', 'GET /shipments/15151515'], array_column($requests(), 'call'));
});

test('the pickup is booked once, and again only after it went wrong', static function () use ($partner, $reset, $requests, $mode, $atPartner): void {
    $reset();
    $booking = booked($partner(), parcel());
    $requests();
    $pickup = static function (?string $date = null) use ($partner, $booking): array {
        $saved = [];
        return [$partner()->requestPickup($booking, $date, static function (array $columns) use (&$saved): void { $saved = $columns; }), $saved];
    };
    same([null, ['pickup_at' => '2026-12-31 12:39:54']], $pickup());
    same(['shipment_id' => [15151515]], $requests()[0]['body']);
    same([null, []], $pickup(), 'already in the queue counts as booked');
    same(['POST /courier/generate/pickup', 'GET /shipments/15151515'], array_column($requests(), 'call'));

    $atPartner(['shipment_status' => 13]);
    check(str_contains((string) $pickup()[0], 'again'), 'a pickup error is retried');
    same(['shipment_id' => [15151515], 'status' => 'retry'], $requests()[2]['body']);
    $mode(['pickup' => 'duplicate']);
    same([null, []], $pickup());

    $mode([]);
    $atPartner(['pickup' => false]);
    $day = date('Y-m-d', strtotime('+4 days'));
    $requests();
    same([null, ['pickup_at' => "$day 00:00:00"]], $pickup($day));
    same(['shipment_id' => [15151515], 'pickup_date' => [$day]], $requests()[0]['body']);
    $mode(['pickup' => 'refused']);
    same('Shiprocket refuses this: Pickup is not available at this address.', refused('refused', $pickup)->getMessage());
    $mode(['pickup' => 'refused_later']);
    same('Shiprocket refuses this: Pickup cannot be scheduled for this day.', refused('refused', static fn () => $pickup($day))->getMessage());
    $mode([]);
    $atPartner(['pickup' => false]);
    refused('refused', static fn () => $pickup('2020-01-01'));
    $mode(['all' => 'down']);
    refused('temporary', $pickup);
});

test('the label, also of a courier that wants the pickup first', static function () use ($partner, $reset, $requests, $mode): void {
    $reset(['label' => 'pickup_first']);
    $booking = booked($partner(), parcel());
    check(str_contains(refused('refused', static fn () => $partner()->labelUrl($booking))->getMessage(), 'only after the pickup is booked'), 'says what to do');
    same(['shipment_id' => [15151515]], array_slice($requests(), -1)[0]['body']);
    $partner()->requestPickup($booking, null, static fn () => null);
    $url = $partner()->labelUrl($booking);
    same('https://example-labels.s3.ap-south-1.amazonaws.com/labels/shipping-label-15151515.pdf', $url);
    foreach (['background', 'five_minutes', 'queue'] as $case) {
        $mode(['label' => $case]);
        same(300, refused('temporary', static fn () => $partner()->labelUrl($booking))->retryAfter);
    }
    $mode([]);
    same('Shiprocket refuses this: No valid shipment ids to print label. Shipment awb not found.', refused('refused', static fn () => $partner()->labelUrl(['partner_shipment_id' => '99']))->getMessage());
    $hosts = [parse_url($url, PHP_URL_HOST) => true, 'apiv2.shiprocket.in' => true, 's3.ap-south-1.amazonaws.com.evil.example' => false, 'evil-shiprocket.in' => false, 'ec2-1-2-3-4.compute.amazonaws.com' => false, '127.0.0.1' => false];
    same($hosts, array_combine(array_keys($hosts), array_map($partner()->isLabelHost(...), array_keys($hosts))));
});

test('a parcel is cancelled when the courier agrees, not when he is asked', static function () use ($partner, $reset, $requests): void {
    $reset();
    $booking = booked($partner(), parcel());
    $requests();
    same(['is_done' => true, 'note' => null], $partner()->cancel($booking));
    same(['ids' => [16161616]], $requests()[0]['body'], 'nothing else: other fields can cancel every order');
    same(true, $partner()->cancel($booking)['is_done'], 'once more does no harm');
    foreach (['asked' => 'Do not hand over', 'rto' => 'comes back to you'] as $case => $words) {
        $reset(['cancel' => $case]);
        $answer = $partner()->cancel(booked($partner(), parcel()));
        same([false, true], [$answer['is_done'], str_contains($answer['note'], $words)], $case);
    }
    $reset(['cancel' => 'silent']); // 204 without a body
    same(true, $partner()->cancel(booked($partner(), parcel()))['is_done']);
    foreach (['too_late' => 'PICKED UP', 'refused_in_200' => 'DELIVERED', 'disabled' => 'disabled for this order'] as $case => $words) {
        $reset(['cancel' => $case]);
        check(str_contains(refused('refused', static fn () => $partner()->cancel(booked($partner(), parcel())))->getMessage(), $words), 'their words are shown');
    }
    $reset(['shipment' => 'down']);
    same(false, $partner()->cancel(booked($partner(), parcel()))['is_done']);
});

test('tracking: state, words, date and events of many parcels in one request', static function () use ($partner, $reset, $requests): void {
    $reset(['track' => ['321055706540' => [
        'track_status' => 1, 'shipment_status' => 17,
        'shipment_track' => [['awb_code' => '321055706540', 'current_status' => 'Out For Delivery', 'courier_name' => 'Delhivery Surface', 'edd' => null]],
        'shipment_track_activities' => [
            ['date' => '2027-01-03 09:10:00', 'status' => 'OFD', 'activity' => 'With <b>Ramesh</b>, call +91 98765-43210 or Mob-09876543210', 'location' => 'Mumbai', 'sr-status' => '17', 'sr-status-label' => 'OUT FOR DELIVERY'],
            ['date' => '2027-01-02 20:00:00', 'status' => 'HUB', 'activity' => '', 'location' => 'NA', 'sr-status' => 'NA', 'sr-status-label' => 'Expected 2027-01-03 10:00'],
            ['date' => '2026-12-31 14:28:00', 'status' => 'PUD', 'activity' => 'PickDone', 'location' => 'Gurugram', 'sr-status' => 42],
            ['date' => null, 'status' => 'X', 'activity' => 'without a time'],
        ],
        'track_url' => 'https://shiprocket.co//tracking/321055706540', 'etd' => '2027-01-04 19:28:00',
    ], 'SF0012' => ['track_status' => 0, 'error' => 'Aahh! There is no activities found in our DB. Please have some patience it will be updated soon.']]]);
    $awbs = ['321055706540', 'SF0012', 'UNKNOWN', ...array_map(static fn (int $n): string => "X$n", range(1, 47))];
    $found = $partner()->track($awbs);
    [$request] = $requests();
    same(['POST /courier/track/awbs', ['awbs' => $awbs]], [$request['call'], $request['body']]);
    same(['321055706540', 'SF0012'], array_map(strval(...), array_keys($found)), 'an unknown one is missing');
    $parcel = $found['321055706540'];
    same([State::OutForDelivery, '17', 'Out For Delivery: With Ramesh, call or Mob-', null, '2027-01-04', 'https://shiprocket.co/tracking/321055706540'], [$parcel->state, $parcel->code, $parcel->text, $parcel->warning, $parcel->eta, $parcel->trackingUrl]);
    same([
        ['code' => '17', 'text' => 'With Ramesh, call or Mob-', 'location' => 'Mumbai', 'at' => '2027-01-03 09:10:00', 'state' => State::OutForDelivery],
        ['code' => 'HUB', 'text' => 'Expected 2027-01-03 10:00', 'location' => '', 'at' => '2027-01-02 20:00:00', 'state' => null],
        ['code' => '42', 'text' => 'PickDone', 'location' => 'Gurugram', 'at' => '2026-12-31 14:28:00', 'state' => State::PickedUp],
    ], $parcel->events);
    same([null, '', 'No news from the courier yet.', null, []], [$found['SF0012']->state, $found['SF0012']->code, $found['SF0012']->text, $found['SF0012']->eta, $found['SF0012']->events]);
    same([], $partner()->track(['NOBODY']));
    refused('refused', static fn () => $partner()->track(array_map(strval(...), range(1, 51))));
});

test('only the shipment status counts, and coming back is not returned', static function () use ($partner, $reset, $mode): void {
    $reset();
    $track = static function (array $data) use ($partner, $mode): Tracking {
        $mode(['track' => ['A1' => $data]]);
        return $partner()->track(['A1'])['A1'];
    };
    $all = [
        'booked' => [1, 2, 3, 4, 5, 13, 15, 19, 20, 27, 52, 59, 60, 61, 62, 63, 67, 68, 79, 80, 81, 83, 88, 89],
        'picked_up' => [6, 42], 'in_transit' => [18, 38, 39, 48, 49, 50, 51, 54, 56, 57, 84, 86, 90], 'out_for_delivery' => [17, 82], 'delivered' => [7], 'failed' => [21, 77],
        'coming_back' => [9, 40, 41, 46, 74, 75, 78, 91], 'returned' => [10, 14], 'cancelled' => [8, 45], 'lost' => [12, 24, 25, 44, 87, 93],
        '' => [11, 16, 22, 23, 26, 43, 47, 55, 71, 72, 73, 76, 85, 94, 95, 96, 500],
    ];
    $mode(['track' => array_combine(array_map(static fn (int $code): string => "C$code", array_merge(...array_values($all))), array_map(static fn (int $code): array => ['track_status' => 1, 'shipment_status' => $code], array_merge(...array_values($all))))]);
    $states = [];
    foreach (array_chunk(array_merge(...array_values($all)), 50) as $codes) {
        foreach ($partner()->track(array_map(static fn (int $code): string => "C$code", $codes)) as $parcel) {
            $states[$parcel->state?->value ?? ''][] = (int) $parcel->code;
        }
    }
    same($all, $states);

    // 15 is "RTO initiated" in the other list, and the text comes from there.
    $parcel = $track(['shipment_status' => '15', 'shipment_track' => [['current_status' => 'RTO INITIATED', 'current_status_id' => 15]]]);
    same([State::Booked, '15', 'RTO INITIATED'], [$parcel->state, $parcel->code, $parcel->text]);
    same([State::Cancelled, '8', 'Ohh! AWB has been cancelled.'], [($parcel = $track(['track_status' => 0, 'error' => 'Ohh! AWB has been cancelled.']))->state, $parcel->code, $parcel->text]);
    same([null, 'Shiprocket reports "On Hold". Please look at the parcel in the Shiprocket panel.'], [($parcel = $track(['shipment_status' => 73, 'shipment_track' => [['current_status' => 'On Hold']]]))->state, $parcel->warning]);
    same('The parcel comes back under the number R77.', $track(['shipment_status' => 9, 'shipment_track' => [['return_awb_code' => 'R77']]])->warning);
    check(str_contains((string) $track(['shipment_status' => 20])->warning, 'Ask for the pickup again'), 'a failed pickup is told');
    same([null, null, []], [($parcel = $track(['shipment_status' => '', 'shipment_track' => null, 'shipment_track_activities' => 'none', 'etd' => '0000-00-00 00:00:00']))->state, $parcel->eta, $parcel->events]);
});

test('the webhook names its parcel, a test or a broken message names none', static function () use ($partner): void {
    $payload = ['awb' => SR_AWB, 'current_status_id' => 15, 'shipment_status_id' => 9, 'order_id' => 'GIMT1001-1', 'sr_order_id' => 16161616, 'scans' => null, 'is_return' => 0];
    same([SR_AWB, SR_AWB, null, null, null, null, null], array_map($partner()->awbOf(...), [$payload, ['awb' => (int) SR_AWB], ['awb' => '123456', 'shipment_status_id' => 7], [], ['awb' => ''], ['awb' => ['x']], ['awb' => "1' OR 1"]]));
    same(['https://shiprocket.co/tracking/A%2F1', false], [$partner()->trackingUrl('A/1'), $partner()->isTest()]);
});

test('no password and no token is ever written down', static function (): void {
    $text = writtenDown();
    check(str_contains($text, 'Shiprocket refused a request'), 'refusals are in the log');
    check(!str_contains($text, SR_PASSWORD) && !str_contains($text, 'eyJ'), 'a secret is in the log');
});
