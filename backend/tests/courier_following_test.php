<?php
declare(strict_types=1);

require_once __DIR__ . '/courier_fixtures.php';

use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\Later;
use Gimt\Courier\CourierException;
use Gimt\Courier\Following;
use Gimt\Courier\Partner;
use Gimt\Courier\State;
use Gimt\Courier\Tracking;
use Gimt\Store\Checkout\OrderService;

/** What the partners say about parcels, and what that does to orders, money and stock. */
dispatchFrom();
$partner = fakePartner();
$staff = signIn('orders');
$staffId = userOf($staff);

/** An order with a booked parcel, both brought into the wanted state without the partner. */
$sent = static function (string $order, string $booking = 'booked', bool $isPaid = false) use ($staffId): array {
    [$id, $product] = parcelOrder(['status' => 'packed'], $isPaid);
    $number = Db::value('SELECT order_number FROM orders WHERE id = ?', [$id]);
    $bookingId = Db::insert('courier_bookings', [
        'order_id' => $id, 'open_order_id' => $id, 'partner' => 'shiprocket', 'reference' => "$number-1", 'status' => $booking, 'courier_name' => 'Delhivery', 'awb' => "AWB-$number-1", 'tracking_url' => 'https://track.test/1',
        'cod_amount' => $isPaid ? '0' : '240.00', 'booked_at' => date('Y-m-d H:i:s'), 'next_check_at' => date('Y-m-d H:i:s'), 'created_by' => $staffId,
    ] + BOX);
    if (in_array($order, ['shipped', 'out_for_delivery', 'delivered'], true)) {
        $shipment = OrderService::ship($id, ['courier' => 'Delhivery', 'tracking_number' => "AWB-$number-1"], null);
        Db::update('courier_bookings', ['shipment_id' => $shipment], ['id' => $bookingId]);
        for ($status = 'shipped'; $status !== $order;) {
            $status = ['shipped' => 'out_for_delivery', 'out_for_delivery' => 'delivered'][$status];
            OrderService::transition($id, $status, null, null);
        }
    } elseif ($order === 'cancelled') {
        OrderService::cancel($id, 'Test', null, byAdmin: true);
    } else {
        Db::update('orders', ['status' => $order], ['id' => $id]);
    }
    Later::run(); // a cancelled order withdraws its parcel
    Db::update('courier_bookings', ['status' => $booking, 'open_order_id' => $id, 'closed_at' => null, 'next_check_at' => date('Y-m-d H:i:s')], ['id' => $bookingId]);
    return [$id, $product, "AWB-$number-1"];
};
/** Order, payment, stock, shipment, booking. */
$see = static fn (int $order, int $product): array => array_values(Db::one('SELECT o.status, o.payment_status, p.stock_qty, (SELECT s.status FROM shipments s WHERE s.order_id = o.id ORDER BY s.id DESC LIMIT 1) AS shipment, (SELECT b.status FROM courier_bookings b WHERE b.order_id = o.id ORDER BY b.id DESC LIMIT 1) AS booking FROM orders o JOIN products p ON p.id = ? WHERE o.id = ?', [$product, $order]));
$news = static fn (int $order): array => Db::column('SELECT title FROM notifications WHERE link = ? ORDER BY id', ["/admin/orders/$order"]);

test('every state of a parcel in every state of its order', static function () use ($partner, $sent, $see): void {
    // Order after the news, [cash order, paid order]; stock 8, with the two books back 10. "=" = as before.
    $expected = [
        'packed' => ['picked_up' => 'shipped', 'in_transit' => 'shipped', 'out_for_delivery' => 'out_for_delivery', 'delivered' => 'delivered', 'failed' => 'shipped', 'coming_back' => '=', 'returned' => '=', 'cancelled' => '=', 'lost' => '=', 'booked' => '='],
        'shipped' => ['picked_up' => '=', 'in_transit' => '=', 'out_for_delivery' => 'out_for_delivery', 'delivered' => 'delivered', 'failed' => '=', 'coming_back' => '=', 'returned' => 'BACK', 'cancelled' => 'packed', 'lost' => '=', 'booked' => '='],
        'out_for_delivery' => ['picked_up' => '=', 'in_transit' => '=', 'out_for_delivery' => '=', 'delivered' => 'delivered', 'failed' => '=', 'coming_back' => '=', 'returned' => 'BACK', 'cancelled' => '=', 'lost' => '=', 'booked' => '='],
        'delivered' => [], 'cancelled' => [], 'returned' => [], 'processing' => [],
    ];
    foreach ($expected as $from => $moves) {
        foreach (State::cases() as $state) {
            foreach ([false, true] as $isPaid) {
                [$order, $product, $awb] = $sent($from, isPaid: $isPaid);
                [, $payment, $stock] = $see($order, $product);
                $partner->tells($awb, $state);
                Following::run(5);
                $to = $moves[$state->value] ?? '=';
                [$status, $paid, $left, , $booking] = $see($order, $product);
                $what = "$from, {$state->value}, " . ($isPaid ? 'paid' : 'cash');
                same($to === 'BACK' ? ($isPaid ? 'packed' : 'cancelled') : ($to === '=' ? $from : $to), $status, $what);
                same($to === 'delivered' ? 'paid' : $payment, $paid, "money: $what");
                same($to === 'BACK' && !$isPaid ? $stock + 2 : $stock, $left, "stock: $what");
                same($from === 'cancelled' && $state === State::Booked ? 'cancelled' : $state->value, $booking, "booking: $what");
            }
        }
    }
});

test('cash delivered: paid once, with the shipment and the mail of a parcel sent by hand', static function () use ($partner, $sent, $see, $news): void {
    [$order, $product, $awb] = $sent('packed');
    $partner->tells($awb, State::PickedUp);
    $mails = Db::value('SELECT COUNT(*) FROM email_outbox');
    Following::run(5);
    same(['shipped', 'unpaid', 8, 'shipped', 'picked_up'], $see($order, $product));
    same([$awb, 'Delhivery', 'https://track.test/1'], array_values(Db::one('SELECT tracking_number, courier, tracking_url FROM shipments WHERE order_id = ?', [$order])));
    check(Db::value('SELECT COUNT(*) FROM email_outbox') > $mails, 'the customer gets the tracking number');
    $partner->tells($awb, State::Delivered);
    makeDue($order);
    Following::run(5);
    same(['delivered', 'paid', 8, 'delivered', 'delivered'], $see($order, $product));
    same(['success', '240.00'], array_values(Db::one("SELECT status, amount FROM payments WHERE order_id = ?", [$order])));
    same([null, null, true], [bookingOf($order)['open_order_id'], bookingOf($order)['next_check_at'], bookingOf($order)['closed_at'] !== null]);
    same([], $news($order));
    // A final state stays, whatever comes later.
    $partner->tells($awb, State::Returned);
    makeDue($order);
    Following::news('shiprocket', $awb);
    Later::run();
    Following::run(5);
    same(['delivered', 'paid', 8, 'delivered', 'delivered'], $see($order, $product));
});

test('on its way back: nothing moves until it has arrived', static function () use ($partner, $sent, $see, $news, $staff): void {
    foreach ([false, true] as $isPaid) {
        [$order, $product, $awb] = $sent('out_for_delivery', 'out_for_delivery', $isPaid);
        $before = $see($order, $product);
        $tell = static function (State $state) use ($partner, $awb, $order): void {
            $partner->tells($awb, $state, 'Consignee refused');
            makeDue($order);
            Following::run(5);
        };
        $tell(State::ComingBack);
        same([$before[0], $before[1], 8, 'failed', 'coming_back'], $see($order, $product));
        // On this way "failed", "in transit" and "out for delivery" are about the shop, not about the customer.
        foreach ([State::InTransit, State::OutForDelivery, State::Failed, State::Cancelled, State::ComingBack] as $state) {
            $tell($state);
            same([$before[0], $before[1], 8, 'failed', 'coming_back'], $see($order, $product), $state->value);
        }
        same(1, count($news($order)), 'told once');
        same([], Db::all('SELECT id FROM refunds WHERE order_id = ?', [$order]));
        $tell(State::Returned);
        same($isPaid ? ['packed', 'paid', 8, 'returned', 'returned'] : ['cancelled', 'unpaid', 10, 'returned', 'returned'], $see($order, $product));
        same(2, count($news($order)));
        same($isPaid ? 200 : 409, $staff->send('POST', "/admin/orders/$order/courier/book", ['partner' => 'shiprocket', 'courier_id' => '10', 'pickup_date' => null] + BOX)['status'], 'only a paid order is sent again');
    }
    check(str_ends_with(bookingOf($order)['reference'], '-2'), 'the second parcel has a number of its own');
});

test('failed attempts: staff hear of each day once', static function () use ($partner, $sent, $see, $news): void {
    [$order, $product, $awb] = $sent('shipped', 'in_transit');
    $days = [['2026-12-01 10:00:00', State::Failed]];
    $ask = static function (State $state) use (&$days, $partner, $awb, $order): void {
        $partner->tells($awb, $state, 'Door closed', events: $days);
        makeDue($order);
        Following::run(5);
    };
    $ask(State::Failed);
    $ask(State::Failed);
    $days[] = ['2026-12-01 18:00:00', State::Failed];
    $ask(State::Failed);
    same([1, 'shipped', 'failed'], [count($news($order)), $see($order, $product)[0], $see($order, $product)[3]]);
    $days[] = ['2026-12-02 11:00:00', State::Failed];
    $ask(State::Failed);
    same(2, count($news($order)));
    $days[] = ['2026-12-03 09:00:00', State::OutForDelivery];
    $ask(State::OutForDelivery);
    same(['out_for_delivery', 'out_for_delivery'], [$see($order, $product)[0], $see($order, $product)[4]]);
    same(4, Db::value('SELECT COUNT(*) FROM courier_events e JOIN courier_bookings b ON b.id = e.booking_id WHERE b.order_id = ?', [$order]), 'every event once');
});

test('lost, or cancelled by the partner: staff decide, money and stock stay', static function () use ($partner, $sent, $see, $news): void {
    [$order, $product, $awb] = $sent('shipped', 'in_transit', true);
    $partner->tells($awb, State::Lost);
    Following::run(5);
    same(['shipped', 'paid', 8, 'failed', 'lost', 1, null], [...$see($order, $product), count($news($order)), bookingOf($order)['open_order_id']]);

    [$order, $product, $awb] = $sent('packed');
    $partner->tells($awb, State::Cancelled);
    Following::run(5);
    same(['packed', 'unpaid', 8, null, 'cancelled', 1], [...$see($order, $product), count($news($order))]);

    [$order, $product, $awb] = $sent('shipped', 'in_transit');
    $partner->tells($awb, State::Cancelled);
    Following::run(5);
    makeDue($order);
    Following::run(5);
    same(['shipped', 'unpaid', 8, 'shipped', 'in_transit', 1], [...$see($order, $product), count($news($order))], 'a cancellation after the pickup is only told, once');
});

test('collected although it was cancelled', static function () use ($partner, $sent, $see, $news): void {
    [$order, $product, $awb] = $sent('packed', 'cancelling');
    $partner->tells($awb, State::PickedUp);
    Following::run(5);
    same(['shipped', 'picked_up', 1], [$see($order, $product)[0], $see($order, $product)[4], count($news($order))]);
    [$order, $product, $awb] = $sent('cancelled', 'cancelling');
    $partner->tells($awb, State::InTransit);
    Following::run(5);
    same(['cancelled', 10, 'in_transit'], [$see($order, $product)[0], $see($order, $product)[2], $see($order, $product)[4]]);
    check(str_contains(implode($news($order)), 'cancelled order'), 'staff hear of it');
});

test('staff may still change a shipment by hand, and mark a parcel as shipped', static function () use ($partner, $sent, $see, $staff): void {
    [$order, $product] = $sent('packed');
    $id = bookingOf($order)['id'];
    same([200, 'shipped'], [$staff->send('POST', "/admin/courier-bookings/$id/shipped")['status'], $see($order, $product)[0]]);
    same(409, $staff->send('POST', "/admin/courier-bookings/$id/shipped")['status'], 'twice');
    same(1, Db::value('SELECT COUNT(*) FROM shipments WHERE order_id = ?', [$order]));
    $shipment = bookingOf($order)['shipment_id'];
    same(200, $staff->send('PATCH', "/admin/shipments/$shipment", ['status' => 'returned'])['status']);
    same(['cancelled', 'unpaid', 10, 'returned', 'returned'], $see($order, $product));
    same(null, bookingOf($order)['open_order_id']);
});

test('pickup trouble is shown until the courier has the parcel', static function () use ($partner, $sent): void {
    [$order, , $awb] = $sent('packed');
    $partner->tells($awb, State::Booked, 'Pickup exception', 'The pickup failed: shop closed.');
    Following::run(5);
    same(['booked', 'The pickup failed: shop closed.'], [bookingOf($order)['status'], bookingOf($order)['problem']]);
    $partner->tells($awb, null, 'Manifested');
    makeDue($order);
    Following::run(5);
    same('The pickup failed: shop closed.', bookingOf($order)['problem']);
    $partner->tells($awb, State::PickedUp);
    makeDue($order);
    Following::run(5);
    same(['picked_up', null], [bookingOf($order)['status'], bookingOf($order)['problem']]);
});

test('asking: many at once, later after an error, and one bad parcel stops nobody', static function () use ($partner, $sent): void {
    Db::exec('UPDATE courier_bookings SET open_order_id = NULL, next_check_at = NULL, closed_at = NOW()');
    $orders = [];
    for ($i = 0; $i < Partner::MAX_TRACKED + 3; $i++) {
        [$orders[], , $awb] = $sent('packed');
        $partner->tells($awb, $i === 1 ? State::OutForDelivery : State::PickedUp);
    }
    $partner->calls = [];
    same([Partner::MAX_TRACKED + 3, ['track 50', 'track 3']], [Following::run(20), $partner->calls]);
    same(0, Following::run(5));
    $wait = static fn (int $order): int => (int) round((strtotime(bookingOf($order)['next_check_at']) - time()) / 60);
    same([180, 60], [$wait($orders[0]), $wait($orders[1])]);

    foreach ([['temporary', null, 30], ['temporary', 5400, 90], ['account', null, 360]] as [$kind, $retryAfter, $minutes]) {
        $partner->silence = new CourierException('No answer.', $kind, retryAfter: $retryAfter);
        makeDue($orders[0]);
        same(1, Following::run(5));
        same($minutes, $wait($orders[0]), $kind);
    }
    makeDue($orders[0]);
    Following::run(5);
    same(1, Db::value("SELECT COUNT(*) FROM notifications WHERE link = '/admin/shipping/partners'"), 'one message a day about the account');
    $partner->silence = null;

    // What is said about the first of two cannot be written.
    makeDue($orders[0]);
    makeDue($orders[2]);
    $partner->news[bookingOf($orders[0])['awb']] = new Tracking(State::InTransit, 'C1', 'Scan', eta: 'soon');
    $partner->tells(bookingOf($orders[2])['awb'], State::InTransit);
    same(2, Following::run(5));
    same(['picked_up', 'in_transit'], [bookingOf($orders[0])['status'], bookingOf($orders[2])['status']]);
});

test('after 60 days nobody asks any more, and staff are told', static function () use ($partner, $sent, $news): void {
    [$order] = $sent('shipped', 'in_transit');
    Db::exec('UPDATE courier_bookings SET booked_at = NOW() - INTERVAL 61 DAY WHERE order_id = ?', [$order]);
    $partner->calls = [];
    Following::run(5);
    same([[], null, 1, 'in_transit'], [$partner->calls, bookingOf($order)['next_check_at'], count($news($order)), bookingOf($order)['status']]);
    makeDue($order); // a late message of the partner
    Following::run(5);
    same(1, count($news($order)), 'staff know it already');
});

test('messages: the right token is thanked, the wrong one is noticed, and neither moves anything itself', static function () use ($partner, $sent, $see): void {
    [$order, $product, $awb] = $sent('shipped', 'in_transit');
    $shop = new Browser();
    $token = str_repeat('ab12', 10);
    $post = static fn (string $path, array $body, array $headers = []): int => $shop->send('POST', "/webhooks/$path", $body, $headers + ['x-gimt-client' => ''])['status'];
    Db::update('courier_bookings', ['next_check_at' => date('Y-m-d H:i:s', time() + 9000)], ['order_id' => $order]);
    $partner->calls = [];
    foreach ([[], ['x-api-key' => 'wrong'], ['authorization' => 'Token wrong']] as $headers) {
        same(401, $post('parcel-1', ['awb' => $awb, 'status' => 'Delivered'], $headers));
    }
    same([401, 404, []], [$post('parcel-1/wrong', ['awb' => $awb]), $post('parcel-2', ['awb' => $awb]), $partner->calls]);
    check(FileCache::get('webhooks:parcel-refused-shiprocket') !== null, 'the page says that the token is wrong');

    // Forged with the right token: the partner says something else, so the order stays.
    $partner->tells($awb, State::InTransit);
    same(200, $post('parcel-1', ['awb' => $awb, 'status' => 'Delivered'], ['x-api-key' => $token]));
    same([['track 1'], 'shipped', 'unpaid', null], [$partner->calls, $see($order, $product)[0], $see($order, $product)[1], FileCache::get('webhooks:parcel-refused-shiprocket')]);

    // Repeated: asked again only after a pause, and otherwise by the next cron run.
    same(200, $post('parcel-1', ['awb' => $awb], ['authorization' => "Bearer $token"]));
    same([1, true], [count($partner->calls), strtotime(bookingOf($order)['next_check_at']) <= time()]);
    $partner->tells($awb, State::Delivered);
    Db::exec('UPDATE courier_bookings SET checked_at = NOW() - INTERVAL 1 MINUTE WHERE order_id = ?', [$order]);
    foreach (['', "/$token"] as $path) {
        same(200, $post("parcel-1$path", ['awb' => $awb], $path === '' ? ['authorization' => "Token $token"] : []));
    }
    same(['delivered', 'paid'], array_slice($see($order, $product), 0, 2));
    foreach ([['awb' => 'UNKNOWN'], ['test' => true], ['awb' => ['a']], []] as $body) {
        same(200, $post('parcel-1', $body, ['x-webhook-token' => $token]));
    }
    same(200, $post('parcel-1', ['awb' => $awb], ['x-api-key' => $token]), 'also about a parcel that is done');
    features(['shop_open' => false]);
    same(200, $post('parcel-1', ['awb' => $awb], ['x-api-key' => $token]), 'also while the shop is closed');
    features(['shop_open' => true]);
});
