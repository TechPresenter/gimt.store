<?php
declare(strict_types=1);

require_once __DIR__ . '/courier_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\Http;
use Gimt\Core\RateLimiter;
use Gimt\Courier\Following;
use Gimt\Courier\State;
use Gimt\Support\Integrations;

/** Parcels from the button to their end: the core together with the three real adapters, each of them against its stub. */

// The labels of the stubs have real addresses. Nothing here may leave this computer, so every https request ends at a closed port.
putenv('HTTPS_PROXY=http://127.0.0.1:1');
putenv('https_proxy=http://127.0.0.1:1');
try {
    Http::request('GET', 'https://labels.invalid/');
    exit("https is not blocked\n");
} catch (RuntimeException $e) {
    str_contains($e->getMessage(), 'resolve') && exit("https is not blocked: {$e->getMessage()}\n");
}

/** One partner as the shop sees it, and the hands on its stub. */
final class StubbedPartner
{
    private readonly string $log;

    /**
     * @param string $courierId a courier that takes this parcel, also with cash
     * @param array<string, string> $modes what goes wrong => the word of the stub for it
     * @param array<string, string> $codes State => the partner's own code
     */
    public function __construct(public readonly string $name, public readonly string $courierId, private readonly array $modes, private readonly array $codes)
    {
        $this->log = $log = Config::storage("$name-flow.log");
        $port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . "/courier_{$name}_stub.php"], ['STUB_LOG' => $log]);
        Config::override(["$name.api" => "http://127.0.0.1:$port" . ($name === 'shadowfax' ? '/api' : '')]);
    }

    /** From now on this goes wrong; '' = nothing. */
    public function fails(string $what): void
    {
        $mode = $what === '' ? '' : $this->modes[$what];
        file_put_contents("$this->log.mode", $this->name === 'shiprocket' && $mode === '' ? '{}' : $mode);
    }

    public function canFail(string $what): bool
    {
        return isset($this->modes[$what]);
    }

    /** What tracking says about this parcel from now on. */
    public function tells(string $awb, State $state): void
    {
        $code = $this->codes[$state->value];
        $at = date('Y-m-d H:i:s');
        if ($this->name === 'shadowfax') {
            $this->change('state', static function (array $all) use ($awb, $code): array {
                $all['orders'][$awb]['status'] = $code;
                $all['orders'][$awb]['tracking_details'][] = ['created' => date('c'), 'location' => 'Delhi', 'status_id' => $code, 'status' => "Now $code", 'remarks' => 'Call 9876501234'];
                return $all;
            });
        } elseif ($this->name === 'shipway') {
            $this->change('tracks', static fn (array $all): array => [$awb => ['shipment_status' => $code, 'shipment_track_activities' => [['date' => $at, 'activity' => "Now $code, call 9876501234", 'location' => 'Delhi']]]] + $all);
        } else {
            $this->change('mode', static fn (array $all): array => ['track' => [$awb => ['shipment_status' => (int) $code, 'shipment_track' => [['current_status' => "Now $code, call 9876501234"]], 'shipment_track_activities' => []]] + ($all['track'] ?? [])] + $all);
        }
    }

    /** @return list<string> paths asked since the last call, without the login */
    public function asked(): array
    {
        $paths = [];
        foreach (is_file($this->log) ? file($this->log) : [] as $line) {
            $request = json_decode($line, true);
            $paths[] = $request['call'] ?? "{$request['method']} {$request['path']}";
        }
        file_put_contents($this->log, '');
        return array_values(array_diff($paths, ['POST /auth/login']));
    }

    /** What the last new order said. @return array{string, float, float} cash or paid, amount, weight in grams */
    public function received(): array
    {
        $body = [];
        foreach (file($this->log) as $line) {
            $request = json_decode($line, true);
            if (preg_match('~create/adhoc|v2orders|v3/clients/orders/$~', $request['path'] ?? $request['call']) === 1) {
                $body = $request['body'];
            }
        }
        return match ($this->name) {
            'shiprocket' => [$body['payment_method'], (float) $body['sub_total'], $body['weight'] * 1000],
            'shipway' => [$body['payment_type'], (float) $body['order_total'], (float) $body['order_weight']],
            'shadowfax' => [$body['order_details']['payment_mode'], (float) $body['order_details']['cod_amount'], (float) $body['order_details']['actual_weight']],
        };
    }

    /** Numbers that the partner has given out and still counts as a parcel. */
    public function parcels(string $reference): int
    {
        $orders = json_decode((string) @file_get_contents("$this->log." . ($this->name === 'shipway' ? 'orders' : 'state')), true) ?? [];
        $living = 0;
        foreach ($orders['orders'] ?? $orders as $key => $order) {
            $isOurs = str_starts_with($order['client_order_id'] ?? (string) $key, "$reference-");
            $living += (int) ($isOurs && ($order['awb'] ?? $order['awb_number'] ?? null) !== null && !in_array($order['status'], ['CANCELED', 'cancelled_by_customer', 'X'], true));
        }
        return $living;
    }

    private function change(string $file, callable $change): void
    {
        file_put_contents("$this->log.$file", json_encode($change(json_decode((string) @file_get_contents("$this->log.$file"), true) ?? [])));
    }
}

dispatchFrom('110001');
$partners = [
    new StubbedPartner('shiprocket', '43', [
        'wallet' => '{"assign":"wallet"}', 'order lost' => '{"create":"lost"}', 'number lost' => '{"assign":"lost"}', 'down' => '{"all":"down"}', 'nothing arrived' => '{"create":"down"}',
        'pickup' => '{"pickup":"refused"}', 'too late' => '{"cancel":"too_late"}', 'cancel lost' => '{"cancel":"lost"}', 'label after pickup' => '{"label":"pickup_first"}',
    ], ['booked' => '3', 'picked_up' => '42', 'in_transit' => '18', 'out_for_delivery' => '17', 'delivered' => '7', 'failed' => '21', 'coming_back' => '9', 'returned' => '10', 'cancelled' => '8', 'lost' => '12']),
    new StubbedPartner('shipway', '7449', [
        'wallet' => 'wallet', 'order lost' => 'hang_up', 'number lost' => 'late_error', 'down' => 'down', 'nothing arrived' => 'lost', 'pickup' => 'no_pickup', 'too late' => 'moving', 'cancel lost' => 'cancel_lost', 'other courier' => 'other_carrier',
    ], ['booked' => 'SCH', 'picked_up' => 'PKP', 'in_transit' => 'INT', 'out_for_delivery' => 'OOD', 'delivered' => 'DEL', 'failed' => 'UND', 'coming_back' => 'RTO', 'returned' => 'RTD', 'cancelled' => 'CAN', 'lost' => 'LOST']),
    new StubbedPartner('shadowfax', 'Regular', [
        'wallet' => 'wallet', 'order lost' => 'line cut', 'number lost' => 'page', 'down' => 'down', 'nothing arrived' => 'booking down', 'cancel lost' => 'cancel cut',
    ], ['booked' => 'ofp', 'picked_up' => 'picked', 'in_transit' => 'recd_at_fwd_hub', 'out_for_delivery' => 'ofd', 'delivered' => 'delivered', 'failed' => 'nc', 'coming_back' => 'rts', 'returned' => 'rts_d', 'cancelled' => 'cancelled_by_customer', 'lost' => 'lost']),
];
const KEYS = ['shiprocket' => 'Right-Password-77', 'shipway' => 'LICENCE-KEY-1', 'shadowfax' => 'good-0123456789abcdef'];
foreach (KEYS as $name => $key) {
    Integrations::save($name, [
        'email' => 'owner@example.com', 'pickup_id' => ['shiprocket' => 'Main Store', 'shipway' => '6430'][$name] ?? '', 'pickup_name' => 'Main', 'pickup_pincode' => $name === 'shipway' ? '122001' : '122003', 'mode' => 'live',
    ], ['secret' => $key, 'webhook_token' => str_repeat('ab12', 10)], true);
}
FileCache::flush('shiprocket');

$staff = signIn('orders');
$newOrder = static fn (bool $isPaid = false): array => parcelOrder(['ship_pincode' => '560008', 'ship_city' => 'Bengaluru', 'ship_state' => 'Karnataka'], $isPaid);
$book = static function (StubbedPartner $partner, int $order) use ($staff): array {
    RateLimiter::clear('book-courier', (string) userOf($staff));
    return $staff->send('POST', "/admin/orders/$order/courier/book", ['partner' => $partner->name, 'courier_id' => $partner->courierId, 'pickup_date' => null] + BOX);
};
$press = static fn (string $button, int $order): array => $staff->send('POST', '/admin/courier-bookings/' . bookingOf($order)['id'] . "/$button");
/** The partner says this about the parcel, and cron hears it. */
$news = static function (StubbedPartner $partner, int $order, State $state): void {
    $partner->tells(bookingOf($order)['awb'], $state);
    makeDue($order);
    Following::run(10);
};
$see = static fn (int $order, int $product): array => array_values(Db::one('SELECT o.status, o.payment_status, p.stock_qty, (SELECT s.status FROM shipments s WHERE s.order_id = o.id ORDER BY s.id DESC LIMIT 1) AS shipment FROM orders o JOIN products p ON p.id = ? WHERE o.id = ?', [$product, $order]));
$mails = static fn (): int => Db::value('SELECT COUNT(*) FROM email_outbox');
$number = static fn (int $order): string => Db::value('SELECT order_number FROM orders WHERE id = ?', [$order]);

foreach ($partners as $partner) {
    test("$partner->name: booked, collected and delivered, with cash and paid", static function () use ($partner, $newOrder, $book, $news, $see, $mails, $staff): void {
        foreach ([false, true] as $isPaid) {
            [$order, $product] = $newOrder($isPaid);
            $partner->asked();
            $answer = $book($partner, $order);
            same(200, $answer['status'], json_encode($answer['error']));
            [$payment, $amount, $grams] = $partner->received();
            same([$isPaid ? 'p' : 'c', 850.0], [strtolower($payment[0]), (float) $grams]);
            // What Shiprocket and Shadowfax get for a paid order is the value of the goods, or no cash at all.
            same($isPaid ? ['shiprocket' => 200.0, 'shipway' => 240.0, 'shadowfax' => 0.0][$partner->name] : 240.0, $amount);
            $row = bookingOf($order);
            same(['booked', $isPaid ? '0.00' : '240.00', true, true, null], [$row['status'], $row['cod_amount'], $row['awb'] !== null, $row['charge'] !== null, $row['label_file']]);
            same($partner->name !== 'shadowfax', $row['pickup_at'] !== null);
            same(null, $row['problem']);
            same(['packed', $isPaid ? 'paid' : 'unpaid', 8, null], $see($order, $product));

            $before = $mails();
            $news($partner, $order, State::Booked);
            same(['packed', 'booked', $before], [$see($order, $product)[0], bookingOf($order)['status'], $mails()], 'nothing has happened yet');
            foreach ([State::PickedUp, State::InTransit, State::InTransit] as $state) {
                $news($partner, $order, $state);
                same(['shipped', $state->value, $before + 1], [$see($order, $product)[0], bookingOf($order)['status'], $mails()], 'one mail with the number');
            }
            same($row['awb'], Db::value('SELECT tracking_number FROM shipments WHERE order_id = ?', [$order]));
            $news($partner, $order, State::Failed);
            same(['shipped', 'failed'], [$see($order, $product)[0], bookingOf($order)['status']]);
            $news($partner, $order, State::OutForDelivery);
            $news($partner, $order, State::Delivered);
            same(['delivered', 'paid', 8, 'delivered'], $see($order, $product));
            same([null, null], [bookingOf($order)['open_order_id'], bookingOf($order)['next_check_at']]);
            $sent = $mails();
            Following::news($partner->name, $row['awb']);
            Following::run(5);
            same($sent, $mails(), 'nothing more after the end');
            same(1, $partner->parcels(Db::value('SELECT order_number FROM orders WHERE id = ?', [$order])));
        }
    });

    test("$partner->name: refused by the customer, back in the shop; and lost", static function () use ($partner, $newOrder, $book, $news, $see): void {
        foreach ([false, true] as $isPaid) {
            [$order, $product] = $newOrder($isPaid);
            $book($partner, $order);
            foreach ([State::InTransit, State::Failed, State::ComingBack] as $state) {
                $news($partner, $order, $state);
            }
            same(['shipped', $isPaid ? 'paid' : 'unpaid', 8, 'failed'], $see($order, $product), 'nothing moves before it is there');
            $news($partner, $order, State::Returned);
            same($isPaid ? ['packed', 'paid', 8, 'returned'] : ['cancelled', 'unpaid', 10, 'returned'], $see($order, $product));

            [$order, $product] = $newOrder($isPaid);
            $book($partner, $order);
            $news($partner, $order, State::InTransit);
            $news($partner, $order, State::Lost);
            same(['shipped', $isPaid ? 'paid' : 'unpaid', 8, 'failed'], $see($order, $product));
            same(['lost', null], [bookingOf($order)['status'], bookingOf($order)['open_order_id']]);
        }
    });

    test("$partner->name: the wallet is empty", static function () use ($partner, $newOrder, $book, $see, $number): void {
        [$order, $product] = $newOrder();
        $partner->fails('wallet');
        $answer = $book($partner, $order);
        $partner->fails('');
        same(409, $answer['status']);
        check(stripos($answer['error']['message'], 'wallet') !== false, $answer['error']['message']);
        same(['refused', null, null], [bookingOf($order)['status'], bookingOf($order)['open_order_id'], bookingOf($order)['awb']]);
        same(0, $partner->parcels($number($order)));
        same(200, $book($partner, $order)['status'], 'after the wallet was filled');
        same([1, 'packed'], [$partner->parcels($number($order)), $see($order, $product)[0]]);
    });

    test("$partner->name: the answer gets lost: asked again until it is known, booked once", static function () use ($partner, $newOrder, $book, $press, $number): void {
        foreach (['order lost', 'number lost'] as $what) {
            [$order] = $newOrder();
            $partner->fails($what);
            same([200, 'unclear'], [$book($partner, $order)['status'], bookingOf($order)['status']], $what);
            $partner->fails('down');
            same(409, $book($partner, $order)['status'], 'no second one meanwhile');
            Db::exec('UPDATE courier_bookings SET next_check_at = NOW() WHERE order_id = ?', [$order]);
            Following::run(5);
            same('unclear', bookingOf($order)['status'], 'still nobody answers');
            $partner->fails('');
            Db::exec('UPDATE courier_bookings SET checked_at = NOW() - INTERVAL 1 MINUTE WHERE order_id = ?', [$order]);
            same(200, $press('refresh', $order)['status'], $what);
            $row = bookingOf($order);
            if ($row['status'] === 'refused') { // Shiprocket: an order without a number was taken back
                same(0, $partner->parcels($number($order)), $what);
                same(200, $book($partner, $order)['status']);
                $row = bookingOf($order);
            }
            same(['booked', true, 1], [$row['status'], $row['awb'] !== null, $partner->parcels($number($order))], $what);
            same($partner->name !== 'shadowfax', $row['pickup_at'] !== null, 'the pickup is asked for, too');
        }
        [$order] = $newOrder();
        $partner->fails('nothing arrived');
        same([200, 'unclear'], [$book($partner, $order)['status'], bookingOf($order)['status']]);
        $partner->fails('');
        makeDue($order);
        Following::run(5);
        same(['refused', null, 0], [bookingOf($order)['status'], bookingOf($order)['open_order_id'], $partner->parcels($number($order))]);
        same([200, 1], [$book($partner, $order)['status'], $partner->parcels($number($order))]);
    });

    test("$partner->name: cancelled in time, too late, and while nobody answers", static function () use ($partner, $newOrder, $book, $press, $see, $number, $news): void {
        [$order, $product] = $newOrder();
        $book($partner, $order);
        same([200, 'cancelled', null], [$press('cancel', $order)['status'], bookingOf($order)['status'], bookingOf($order)['open_order_id']]);
        same([0, 'packed', 8], [$partner->parcels($number($order)), $see($order, $product)[0], $see($order, $product)[2]]);
        same([200, 1], [$book($partner, $order)['status'], $partner->parcels($number($order))], 'the order gets a new parcel');

        $partner->fails('down');
        same([409, 'booked'], [$press('cancel', $order)['status'], bookingOf($order)['status']]);
        $partner->fails('');
        if ($partner->canFail('too late')) {
            $partner->fails('too late');
            same([409, 'booked'], [$press('cancel', $order)['status'], bookingOf($order)['status']]);
            $partner->fails('');
        } else {
            $partner->tells(bookingOf($order)['awb'], State::InTransit); // the shop does not know that yet
            same([200, 'cancelling'], [$press('cancel', $order)['status'], bookingOf($order)['status']]);
        }
        $news($partner, $order, State::InTransit);
        same(['shipped', 'in_transit'], [$see($order, $product)[0], bookingOf($order)['status']]);
        same(409, $press('cancel', $order)['status']);
    });

    test("$partner->name: the answer to a cancellation gets lost", static function () use ($partner, $newOrder, $book, $press, $number): void {
        [$order] = $newOrder();
        $book($partner, $order);
        $partner->fails('cancel lost');
        same([409, 'booked', 0], [$press('cancel', $order)['status'], bookingOf($order)['status'], $partner->parcels($number($order))]);
        $partner->fails('');
        $press('cancel', $order);
        makeDue($order); // what the second request has not told, tracking tells
        Following::run(5);
        same(['cancelled', null], [bookingOf($order)['status'], bookingOf($order)['open_order_id']]);
        same([200, 1], [$book($partner, $order)['status'], $partner->parcels($number($order))], 'the order gets a new parcel');
    });

    if ($partner->canFail('pickup')) {
        test("$partner->name: no pickup: the parcel is booked, and staff read why", static function () use ($partner, $newOrder, $book, $press): void {
            [$order] = $newOrder();
            $partner->fails('pickup');
            same(200, $book($partner, $order)['status']);
            same(['booked', null, true], [bookingOf($order)['status'], bookingOf($order)['pickup_at'], bookingOf($order)['problem'] !== null]);
            $partner->fails('');
            same([200, null, true], [$press('pickup', $order)['status'], bookingOf($order)['problem'], bookingOf($order)['pickup_at'] !== null]);
        });
    }
}

test('shiprocket: some couriers give the label only after the pickup is booked', static function () use ($partners, $newOrder, $book): void {
    [$shiprocket] = $partners;
    [$order] = $newOrder();
    $shiprocket->fails('label after pickup');
    $shiprocket->asked();
    same(200, $book($shiprocket, $order)['status']);
    $shiprocket->fails('');
    same(['POST /courier/generate/pickup', 'POST /courier/generate/label'], array_slice($shiprocket->asked(), -2));
});

test('shipway: the price of a courier that was not taken is forgotten', static function () use ($partners, $newOrder, $book): void {
    [, $shipway] = $partners;
    [$order] = $newOrder();
    $shipway->fails('other courier');
    same(200, $book($shipway, $order)['status']);
    $shipway->fails('');
    same(['Ecom Express', '3411', null], [bookingOf($order)['courier_name'], bookingOf($order)['courier_id'], bookingOf($order)['charge']]);
});

test('keys, tokens and phone numbers of drivers are written down nowhere', static function (): void {
    $text = writtenDown() . json_encode([Db::all('SELECT * FROM courier_bookings'), Db::all('SELECT * FROM courier_events')]);
    foreach ([...KEYS, base64_encode('owner@example.com:LICENCE-KEY-1'), 'eyJhbGciOiJIUzI1NiJ9', str_repeat('ab12', 10), '9876501234'] as $secret) {
        check(!str_contains($text, $secret), "$secret is there");
    }
});
