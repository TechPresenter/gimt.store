<?php
declare(strict_types=1);

require_once __DIR__ . '/courier_fixtures.php';

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Later;
use Gimt\Core\RateLimiter;
use Gimt\Courier\Bookings;
use Gimt\Courier\CourierException;
use Gimt\Courier\Following;
use Gimt\Courier\Labels;
use Gimt\Courier\OrderParcel;
use Gimt\Courier\Partners;
use Gimt\Courier\State;
use Gimt\Store\Checkout\OrderService;
use Gimt\Support\Integrations;
use Gimt\Support\Settings;

/** Booking and cancelling parcels: money leaves here, so a parcel must never be booked twice or forgotten. */
dispatchFrom();
$partner = fakePartner();
$staff = signIn('orders');
$book = static function (int $order, array $more = []) use ($staff): array {
    RateLimiter::clear('book-courier', (string) userOf($staff)); // the whole file books with one person
    return $staff->send('POST', "/admin/orders/$order/courier/book", $more + ['partner' => 'shiprocket', 'courier_id' => '10', 'pickup_date' => null] + BOX);
};
$orderRow = static fn (int $id): array => Db::one('SELECT * FROM orders WHERE id = ?', [$id]);
$unclear = new CourierException('The partner gave no clear answer.', 'temporary', isUnclear: true);
$ago = static fn (int $id, int $seconds) => Db::exec('UPDATE courier_bookings SET created_at = NOW() - INTERVAL ? SECOND, checked_at = NULL, next_check_at = NOW() WHERE id = ?', [$seconds, $id]);
$news = static fn (int $order): int => Db::value('SELECT COUNT(*) FROM notifications WHERE link = ?', ["/admin/orders/$order"]);

test('booking: one parcel, everything written down, the customer hears nothing yet', static function () use ($partner, $book, $orderRow): void {
    [$order] = parcelOrder(['cod_fee' => '30.00', 'grand_total' => '270.00']);
    $partner->calls = [];
    $answer = $book($order, ['pickup_date' => date('Y-m-d', time() + 86400)]);
    same(200, $answer['status'], json_encode($answer['error']));
    same(['rates', 'book', 'pickup ' . date('Y-m-d', time() + 86400), 'label'], $partner->calls);
    $row = bookingOf($order);
    same(['booked', $order, 'Delhivery Surface', '62.50', '270.00', 0], [$row['status'], $row['open_order_id'], $row['courier_name'], $row['charge'], $row['cod_amount'], (int) $row['is_test']]);
    same(["OPS1-1", "AWB-OPS1-1", "https://track.test/AWB-OPS1-1"], [$row['reference'], $row['awb'], $row['tracking_url']]);
    same(['packed', 0, 0], [$orderRow($order)['status'], Db::value('SELECT COUNT(*) FROM shipments'), Db::value('SELECT COUNT(*) FROM email_outbox')]);
    $parcel = end($partner->parcels);
    same([27000, 20000, 7000, 0, 850], [$parcel->codAmount, $parcel->value, $parcel->shipping, $parcel->discount, $parcel->weightGrams]);
    same(['9876500000', '9876543210'], [$parcel->customer['phone'], $parcel->sender['phone']]);
    same([false, true, true, true], [$answer['data']['can_book'], $answer['data']['bookings'][0]['can_cancel'], $answer['data']['bookings'][0]['can_mark_shipped'], $answer['data']['bookings'][0]['can_request_pickup']]);
    same(0, Db::value('SELECT COUNT(*) FROM order_events WHERE order_id = ? AND status = ? AND is_public = 1', [$order, 'courier']));
});

test('the parcel holds only goods, and the coupon counts once', static function () use ($partner, $orderRow): void {
    [$paper, $file] = [makeProduct(['weight_grams' => 300]), makeProduct(['type' => 'digital', 'weight_grams' => 0])];
    $buyer = userOf(signIn('customer', 'store'));
    $id = makeOrder($buyer, [[$paper, '500.00', 2, '18', '4820', null, '100.00'], [$file, '50.00', 1, '18', '4901', null, '0']], ['status' => 'packed', 'payment_method' => 'cashfree', 'payment_status' => 'paid', 'ship_landmark' => 'Near the school']);
    $parcel = OrderParcel::build($orderRow($id), 'X-1', BOX);
    same([0, false, 90000, 10000, 1], [$parcel->codAmount, $parcel->isCod(), $parcel->value, $parcel->discount, count($parcel->items)]);
    same([50000, 2, 'Near the school'], [$parcel->items[0]['price'], $parcel->items[0]['qty'], $parcel->customer['line2']]);
    $desk = OrderParcel::suggested($orderRow($id));
    same([600 + Settings::get('parcel.packaging_grams'), 0], [$desk['weight_grams'], $desk['items_without_weight']]);
});

test('an order that already has a parcel gets no second one', static function () use ($partner, $book, $staff): void {
    [$order] = parcelOrder();
    $book($order);
    $partner->calls = [];
    $again = $book($order);
    same([409, []], [$again['status'], $partner->calls]);
    check(str_contains($again['error']['message'], 'already booked with Shiprocket'), $again['error']['message']);
    $byHand = $staff->send('POST', "/admin/orders/$order/ship", ['courier' => 'DTDC', 'tracking_number' => 'D1']);
    same(409, $byHand['status']);
    check(str_contains($byHand['error']['message'], 'Shiprocket'), $byHand['error']['message']);
    same(409, $staff->send('POST', "/admin/orders/$order/status", ['status' => 'shipped'])['status']);
    same(1, count($staff->send('POST', '/admin/orders/bulk-status', ['ids' => [$order], 'status' => 'shipped'])['data']['skipped']));
});

test('who and what cannot be booked', static function () use ($partner, $book, $staff): void {
    $partner->calls = [];
    $refused = static function (array $values, string $words, array $more = []) use ($book): void {
        [$order] = parcelOrder($values);
        $answer = $book($order, $more);
        same(409, $answer['status'], $words);
        check(str_contains($answer['error']['message'], $words), $answer['error']['message']);
        same(null, Db::value('SELECT id FROM courier_bookings WHERE order_id = ?', [$order]));
    };
    $refused(['status' => 'placed'], 'processing first');
    foreach (['shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned', 'pending_payment'] as $status) {
        $refused(['status' => $status], 'processing or packed');
    }
    $refused(['is_demo' => 1], 'sample order');
    $refused(['is_test' => 1], 'test money');
    $refused(['ship_pincode' => '0'], 'address is not complete');
    $refused(['contact_phone' => '+971501234567'], '10-digit');
    $refused(['payment_method' => 'cashfree', 'payment_status' => 'refunded'], 'gone back');
    $refused(['has_physical' => 0], 'Nothing in this order');
    $buyer = userOf(signIn('customer', 'store'));
    foreach ([['49999.99', 200], ['50000.00', 409]] as [$price, $status]) {
        $order = makeOrder($buyer, [[makeProduct(), $price, 1, '18', '4901', null, '0']], ['status' => 'processing']);
        $answer = $book($order);
        same($status, $answer['status'], $price);
        check($status === 200 || str_contains($answer['error']['message'], 'e-way bill'), 'e-way bill');
    }
    same(['rates', 'book', 'pickup soon', 'label'], $partner->calls, 'only the one below the limit reached the partner');
    // Prices, keys and sizes come from the server or are checked there.
    [$order] = parcelOrder();
    same(409, $book($order, ['courier_id' => '999'])['status'], 'a courier the partner did not name');
    same(422, $book($order, ['weight_grams' => 0])['status']);
    same(422, $book($order, ['weight_grams' => 50001])['status']);
    same(422, $book($order, ['pickup_date' => '2020-01-01'])['status']);
    same(422, $book($order, ['partner' => 'dhl'])['status']);
    same(409, $book($order, ['partner' => 'shipway'])['status'], 'a partner without keys');
    same(200, $book($order, ['charge' => 1, 'price' => 1, 'courier_name' => 'Cheap', 'cod_amount' => 0])['status']);
    $row = bookingOf($order);
    same(['62.50', 'Delhivery Surface', '240.00'], [$row['charge'], $row['courier_name'], $row['cod_amount']]);
});

test('rates are asked once for the same parcel and carry rupees', static function () use ($partner, $staff): void {
    [$order] = parcelOrder();
    $partner->calls = [];
    $ask = static fn (array $box): array => $staff->send('POST', "/admin/orders/$order/courier/rates", ['partner' => 'shiprocket'] + $box);
    same([62.5, '10', 4], [$ask(BOX)['data'][0]['price'], $ask(BOX)['data'][0]['courier_id'], $ask(BOX)['data'][0]['days']]);
    $ask(['weight_grams' => 900] + BOX);
    same(['rates', 'rates'], $partner->calls);
    $partner->silence = new CourierException('Shiprocket is busy.', 'temporary');
    same([409, 'Shiprocket is busy.'], [($answer = $ask(['weight_grams' => 901] + BOX))['status'], $answer['error']['message']]);
    $partner->silence = null;
});

test('test mode: only a test order moves with it', static function () use ($book, $orderRow): void {
    $test = fakePartner('shadowfax', ['mode' => 'test']);
    $test->isTest = true;
    $test->rates = [['courier_id' => null, 'courier_name' => 'Shadowfax', 'price' => null, 'days' => null, 'note' => null]];
    [$real] = parcelOrder();
    [$sample] = parcelOrder(['is_test' => 1]);
    foreach ([$real => 'processing', $sample => 'packed'] as $order => $status) {
        same(200, $book($order, ['partner' => 'shadowfax', 'courier_id' => null])['status']);
        same([$status, 1], [$orderRow($order)['status'], (int) bookingOf($order)['is_test']]);
        $test->tells(bookingOf($order)['awb'], State::Delivered);
        makeDue($order);
    }
    Following::run(5);
    same(['processing', 'unpaid', 'delivered', 'paid'], [$orderRow($real)['status'], $orderRow($real)['payment_status'], $orderRow($sample)['status'], $orderRow($sample)['payment_status']]);
    same(['delivered', null], [bookingOf($real)['status'], bookingOf($real)['shipment_id']]);
    [$demo] = parcelOrder(['is_demo' => 1]);
    same(409, $book($demo, ['partner' => 'shadowfax', 'courier_id' => null])['status'], 'a sample order, also not in test mode');
});

test('refused: nothing stays open and the order can be booked again', static function () use ($partner, $book, $orderRow): void {
    [$order] = parcelOrder();
    foreach ([['Not serviceable.', 'refused'], ['The wallet is empty.', 'account'], ['Too many requests.', 'temporary']] as $n => [$message, $kind]) {
        $partner->refusal = new CourierException($message, $kind);
        $answer = $book($order);
        same([409, $message], [$answer['status'], $answer['error']['message']]);
        $row = bookingOf($order);
        same(['refused', null, null, $message, 'OPS' . Db::value('SELECT SUBSTR(order_number, 4) FROM orders WHERE id = ?', [$order]) . '-' . ($n + 1)], [$row['status'], $row['open_order_id'], $row['next_check_at'], $row['problem'], $row['reference']]);
    }
    $partner->refusal = null;
    same(200, $book($order)['status']);
    same(['packed', 4], [$orderRow($order)['status'], Db::value('SELECT COUNT(DISTINCT reference) FROM courier_bookings WHERE order_id = ?', [$order])]);
});

test('no clear answer: nothing is sent again, the shop asks until it knows', static function () use ($partner, $book, $staff, $unclear, $ago, $news): void {
    [$found] = parcelOrder();
    [$lost] = parcelOrder();
    $partner->refusal = $unclear;
    foreach ([$found, $lost] as $order) {
        $answer = $book($order);
        same([200, 'unclear', false, false], [$answer['status'], $answer['data']['bookings'][0]['status'], $answer['data']['can_book'], $answer['data']['bookings'][0]['can_cancel']]);
        same(409, $book($order)['status']);
        $wait = strtotime(bookingOf($order)['next_check_at']) - time();
        check($wait > 50 && $wait <= 60, "asked in a minute, not in $wait s");
    }
    $partner->refusal = null;
    $partner->calls = [];
    same(409, $staff->send('POST', '/admin/courier-bookings/' . bookingOf($found)['id'] . '/refresh')['status'], 'not in the first seconds');
    same([], $partner->calls);

    $partner->isKnown = new CourierException('Busy.', 'temporary');
    foreach ([300, 900, 3600, 21600, 21600] as $seconds) {
        $ago(bookingOf($found)['id'], 600);
        Db::exec('UPDATE courier_bookings SET next_check_at = NULL WHERE order_id = ?', [$lost]);
        same(1, Following::run(5));
        $wait = strtotime(bookingOf($found)['next_check_at']) - time();
        check(abs($wait - $seconds) < 5, "$wait instead of $seconds");
    }
    same('unclear', bookingOf($found)['status']);

    $partner->isKnown = true;
    $ago(bookingOf($found)['id'], 600);
    $answer = $staff->send('POST', '/admin/courier-bookings/' . bookingOf($found)['id'] . '/refresh');
    same([200, 'booked'], [$answer['status'], $answer['data']['bookings'][0]['status']]);

    $partner->isKnown = false;
    $before = $news($lost);
    $ago(bookingOf($lost)['id'], 600);
    Following::run(5);
    same(['refused', null, $before + 1], [bookingOf($lost)['status'], bookingOf($lost)['open_order_id'], $news($lost)]);
    $partner->isKnown = true;
    same(200, $book($lost)['status']);
    same(0, count(array_keys($partner->calls, 'book')) - 1, 'one booking, for the parcel that was not there');
});

test('an AWB that is missing after a success counts as unclear, and so does an error of our own', static function () use ($partner, $book): void {
    [$order] = parcelOrder();
    $partner->midway = static fn () => Db::exec('UPDATE courier_bookings SET awb = NULL WHERE order_id = ?', [$order]);
    same([200, 'unclear'], [$book($order)['status'], bookingOf($order)['status']]);
    [$order] = parcelOrder();
    $partner->midway = static fn () => throw new LogicException('A mistake in the adapter');
    same([200, 'unclear', true], [$book($order)['status'], bookingOf($order)['status'], bookingOf($order)['awb'] !== null]);
    $partner->midway = null;
});

test('label and pickup may fail: the parcel is booked all the same', static function () use ($partner, $book): void {
    [$order] = parcelOrder();
    $partner->label = new CourierException('No label.', 'temporary');
    $partner->pickup = new CourierException('No driver on Sunday.', 'refused');
    $answer = $book($order);
    [$partner->label, $partner->pickup] = [null, 'The courier comes tomorrow.'];
    same([200, 'booked', false, 'The pickup is not confirmed: No driver on Sunday.'], [$answer['status'], $answer['data']['bookings'][0]['status'], $answer['data']['bookings'][0]['has_label'], $answer['data']['bookings'][0]['problem']]);
    [$order] = parcelOrder();
    same('The courier comes tomorrow.', $book($order)['data']['bookings'][0]['problem']);
    $partner->pickup = null;
});

test('the process ends before the pickup is asked for: staff read that nobody comes yet', static function () use ($partner, $book, $staff): void {
    [$order] = parcelOrder();
    $partner->pickup = new LogicException('The end');
    same(500, $book($order)['status']);
    $partner->pickup = null;
    $shown = $staff->send('GET', "/admin/orders/$order/courier")['data']['bookings'][0];
    same(['booked', true, true], [$shown['status'], $shown['can_request_pickup'], str_contains((string) $shown['problem'], 'No pickup')]);
    same([200, null], [$staff->send('POST', "/admin/courier-bookings/{$shown['id']}/pickup")['status'], bookingOf($order)['problem']]);
});

test('a parcel can count as shipped at once, and is taken back when nobody comes', static function () use ($partner, $book, $staff, $orderRow): void {
    Settings::update(['parcel' => ['ship_when' => 'booked'] + Settings::get('parcel')]);
    [$order] = parcelOrder();
    $answer = $book($order);
    Settings::update(['parcel' => ['ship_when' => 'picked_up'] + Settings::get('parcel')]);
    $row = bookingOf($order);
    same(['shipped', 'booked', false], [$orderRow($order)['status'], $row['status'], $answer['data']['bookings'][0]['can_mark_shipped']]);
    same($row['awb'], Db::value('SELECT tracking_number FROM shipments WHERE id = ?', [$row['shipment_id']]));
    same(200, $staff->send('POST', "/admin/courier-bookings/{$row['id']}/cancel")['status']);
    same(['packed', 'unpaid', 'cancelled', 'returned'], [$orderRow($order)['status'], $orderRow($order)['payment_status'], bookingOf($order)['status'], Db::value('SELECT status FROM shipments WHERE id = ?', [$row['shipment_id']])]);
    same(200, $book($order)['status']);
});

test('cancel: done, only asked for, refused, too late', static function () use ($partner, $book, $staff, $orderRow): void {
    $cancel = static fn (int $order): array => $staff->send('POST', '/admin/courier-bookings/' . bookingOf($order)['id'] . '/cancel');
    [$order, $product] = parcelOrder();
    $book($order);
    $stock = Db::value('SELECT stock_qty FROM products WHERE id = ?', [$product]);
    same([200, 'cancelled', null, 'packed', $stock], [$cancel($order)['status'], bookingOf($order)['status'], bookingOf($order)['open_order_id'], $orderRow($order)['status'], Db::value('SELECT stock_qty FROM products WHERE id = ?', [$product])]);
    same(409, $cancel($order)['status'], 'twice');

    $book($order);
    $partner->cancelled = ['is_done' => false, 'note' => 'The courier confirms it later.'];
    same([200, 'cancelling', $order], [$cancel($order)['status'], bookingOf($order)['status'], bookingOf($order)['open_order_id']]);
    same(409, $book($order)['status'], 'still open');
    $partner->tells(bookingOf($order)['awb'], State::Cancelled);
    makeDue($order);
    Following::run(5);
    same(['cancelled', null], [bookingOf($order)['status'], bookingOf($order)['open_order_id']]);

    $book($order);
    $partner->cancelled = new CourierException('It is already on its way.', 'refused');
    same([409, 'booked'], [$cancel($order)['status'], bookingOf($order)['status']]);
    $partner->cancelled = ['is_done' => true, 'note' => null];
    Db::exec("UPDATE courier_bookings SET status = 'in_transit' WHERE id = ?", [bookingOf($order)['id']]);
    $partner->calls = [];
    same([409, []], [$cancel($order)['status'], $partner->calls]);
});

test('an old question does not touch a parcel that was found meanwhile', static function () use ($partner, $book, $unclear): void {
    [$order] = parcelOrder();
    $partner->refusal = $unclear;
    $book($order);
    $partner->refusal = null;
    $old = bookingOf($order);
    Bookings::recover($old);
    [$partner->calls, $partner->isKnown] = [[], false]; // at this moment the partner does not know it
    Bookings::recover($old);
    $partner->isKnown = true;
    same([[], 'booked', "AWB-{$old['reference']}"], [$partner->calls, bookingOf($order)['status'], bookingOf($order)['awb']]);
});

test('a cancellation that the partner never confirms can be closed when the shop has stopped asking', static function () use ($partner, $book, $staff): void {
    [$order] = parcelOrder();
    $book($order);
    $id = bookingOf($order)['id'];
    $cancel = static fn (): int => $staff->send('POST', "/admin/courier-bookings/$id/cancel")['status'];
    $canCancel = static fn (): bool => $staff->send('GET', "/admin/orders/$order/courier")['data']['bookings'][0]['can_cancel'];
    $partner->cancelled = ['is_done' => false, 'note' => 'The courier confirms it later.'];
    same([200, 'cancelling', false, 409], [$cancel(), bookingOf($order)['status'], $canCancel(), $cancel()]);
    Db::exec('UPDATE courier_bookings SET next_check_at = NOW(), booked_at = NOW() - INTERVAL 61 DAY WHERE id = ?', [$id]);
    Following::run(5);
    same([true, 200, 'cancelled', null], [$canCancel(), $cancel(), bookingOf($order)['status'], bookingOf($order)['open_order_id']]);
    check(str_contains(bookingOf($order)['problem'], bookingOf($order)['reference']), 'says what to look for');
    $partner->cancelled = ['is_done' => true, 'note' => null];
    same(200, $book($order)['status']);
});

test('a partner that stays silent for a day: staff may close the booking', static function () use ($partner, $book, $staff, $unclear, $ago): void {
    [$order] = parcelOrder();
    $partner->refusal = $unclear;
    $book($order);
    $partner->refusal = null;
    $id = bookingOf($order)['id'];
    same(409, $staff->send('POST', "/admin/courier-bookings/$id/cancel")['status']);
    $ago($id, 90000);
    same(true, $staff->send('GET', "/admin/orders/$order/courier")['data']['bookings'][0]['can_cancel']);
    same([200, 'cancelled'], [$staff->send('POST', "/admin/courier-bookings/$id/cancel")['status'], bookingOf($order)['status']]);
    check(str_contains(bookingOf($order)['problem'], bookingOf($order)['reference']), 'says what to look for');
});

test('a cancelled order takes its parcel with it, or somebody hears of it', static function () use ($partner, $book, $staff, $unclear, $ago, $news): void {
    $cancelOrder = static fn (int $order): int => $staff->send('POST', "/admin/orders/$order/cancel", ['reason' => 'Changed their mind'])['status'];
    [$order] = parcelOrder();
    $book($order);
    $partner->calls = [];
    same([200, ['cancel'], 'cancelled', 0], [$cancelOrder($order), $partner->calls, bookingOf($order)['status'], $news($order)]);

    [$order] = parcelOrder();
    $book($order);
    $partner->cancelled = new CourierException('Busy.', 'temporary');
    same([200, 'booked', 1], [$cancelOrder($order), bookingOf($order)['status'], $news($order)]);
    check(str_starts_with(Db::value('SELECT title FROM notifications WHERE link = ?', ["/admin/orders/$order"]), 'Do not hand over'), 'says what matters');
    $partner->cancelled = ['is_done' => true, 'note' => null];
    $partner->tells(bookingOf($order)['awb'], null);
    makeDue($order);
    Following::run(5);
    same('cancelled', bookingOf($order)['status'], 'tried again after the next question');

    // Cancelled while nobody knows whether the parcel exists: once it is found, it is cancelled too.
    [$order] = parcelOrder();
    $partner->refusal = $unclear;
    $book($order);
    $partner->refusal = null;
    same([200, 'unclear'], [$cancelOrder($order), bookingOf($order)['status']]);
    $partner->isKnown = true;
    $ago(bookingOf($order)['id'], 600);
    $partner->calls = [];
    Following::run(5);
    same([['recover', 'cancel'], 'cancelled'], [$partner->calls, bookingOf($order)['status']], 'no label, no pickup');

    // Cancelled in the middle of the booking.
    [$order] = parcelOrder();
    $partner->midway = static function () use ($order): void {
        OrderService::cancel($order, 'Too slow', null, byAdmin: true);
        Later::run();
    };
    $partner->calls = [];
    $book($order);
    $partner->midway = null;
    same([['book', 'cancel'], 'cancelled'], [array_values(array_diff($partner->calls, ['rates'])), bookingOf($order)['status']]);
});

test('two people book the same order at the same moment', static function () use ($staff): void {
    [$order] = parcelOrder();
    $log = Config::storage('booked.txt');
    $results = bookInProcesses($staff, $order, $log, 3);
    sort($results);
    same([200, 409, 409], $results);
    same([1, 1, 'booked'], [count(file($log)), Db::value('SELECT COUNT(*) FROM courier_bookings WHERE order_id = ?', [$order]), bookingOf($order)['status']]);
});

test('the process dies in the middle: the parcel is found, never booked again', static function () use ($partner, $staff, $book, $ago): void {
    [$order] = parcelOrder();
    $log = Config::storage('crashed.txt');
    bookInProcesses($staff, $order, $log, 1, ends: true);
    same(['booking', true, 1], [bookingOf($order)['status'], bookingOf($order)['awb'] !== null, count(file($log))]);
    $partner->calls = [];
    same(409, $book($order)['status']);
    same(0, Following::run(5), 'too early to know');
    $ago(bookingOf($order)['id'], 200);
    same('unclear', $staff->send('GET', "/admin/orders/$order/courier")['data']['bookings'][0]['status']);
    same(1, Following::run(5));
    same([['recover', 'pickup soon', 'label'], 'booked'], [$partner->calls, bookingOf($order)['status']]);
});

test('labels: fetched once, private, only from the partner, deleted in the end', static function () use ($partner, $book, $staff): void {
    $port = startStub(static fn (int $port): array => ['-S', "127.0.0.1:$port", __DIR__ . '/courier_label_stub.php']);
    $partner->label = "http://127.0.0.1:$port/label.pdf";
    [$order] = parcelOrder();
    $answer = $book($order);
    $row = bookingOf($order);
    same([true, null], [$answer['data']['bookings'][0]['has_label'], $answer['data']['bookings'][0]['label_url']]);
    check(str_starts_with($row['label_file'], "{$row['id']}-") && is_file(Config::storage("labels/{$row['label_file']}")) && is_file(Config::storage('labels/.htaccess')), 'stored outside the web root');
    $label = $staff->send('GET', "/admin/courier-bookings/{$row['id']}/label")['response'];
    same([200, 'application/pdf', true], [$label->status, $label->getHeader('Content-Type'), str_contains((string) $label->getHeader('Cache-Control'), 'no-store')]);
    check(str_starts_with($label->getHeader('Content-Disposition'), 'inline'), 'shown in the browser');
    unlink(Config::storage("labels/{$row['label_file']}"));
    same(200, $staff->send('GET', "/admin/courier-bookings/{$row['id']}/label")['status'], 'a lost file is fetched again');

    foreach (["http://127.0.0.1:$port/login", "http://localhost:$port/label.pdf", "file:///etc/passwd", "ftp://127.0.0.1/x"] as $url) {
        $partner->label = $url;
        [$other] = parcelOrder();
        same(false, $book($other)['data']['bookings'][0]['has_label'], $url);
        same(404, $staff->send('GET', '/admin/courier-bookings/' . bookingOf($other)['id'] . '/label')['status']);
    }
    $partner->label = null;
    $file = Config::storage('labels/' . bookingOf($order)['label_file']);
    Db::exec("UPDATE courier_bookings SET status = 'delivered', closed_at = NOW() - INTERVAL 59 DAY WHERE id = ?", [$row['id']]);
    same([0, true], [Labels::cleanup(), is_file($file)]);
    Db::exec('UPDATE courier_bookings SET closed_at = NOW() - INTERVAL 61 DAY WHERE id = ?', [$row['id']]);
    same([1, false, null], [Labels::cleanup(), is_file($file), bookingOf($order)['label_file']]);
});

test('rights: who sees, who books, who holds the keys', static function (): void {
    [$order] = parcelOrder();
    $paths = [['GET', "/admin/orders/$order/courier"], ['POST', "/admin/orders/$order/courier/book"], ['GET', '/admin/courier-bookings'], ['GET', '/admin/shipping/partners'], ['PUT', '/admin/shipping/partners/shiprocket'], ['DELETE', '/admin/shipping/partners/shadowfax'], ['POST', '/admin/shipping/partners/shiprocket/check']];
    foreach (['guest' => [401, 401, 401, 401, 401, 401, 401], 'catalog' => [403, 403, 403, 403, 403, 403, 403], 'accounts' => [200, 403, 403, 403, 403, 403, 403], 'orders' => [200, 422, 200, 403, 403, 403, 403], 'manager' => [200, 422, 200, 200, 403, 403, 403]] as $role => $expected) {
        $browser = $role === 'guest' ? new Browser() : signIn($role);
        same($expected, array_map(static fn (array $path): int => $browser->send($path[0], $path[1], $path[0] === 'GET' ? null : [])['status'], $paths), $role);
    }
});

test('the settings page: keys go in and never come out', static function () use ($partner): void {
    $owner = signIn('super_admin');
    $admin = signIn('manager');
    Db::exec("UPDATE courier_bookings SET open_order_id = NULL, next_check_at = NULL, closed_at = NOW()");
    same(200, $owner->send('DELETE', '/admin/shipping/partners/shiprocket')['status']);
    same(null, Integrations::row('shiprocket'));
    $partner->calls = [];
    $save = static fn (array $body, string $name = 'shiprocket'): array => $owner->send('PUT', "/admin/shipping/partners/$name", $body);
    same(422, $save(['email' => 'api@shop.test', 'is_active' => true])['status'], 'no key at all');
    $saved = $save(['email' => 'api@shop.test', 'secret' => 'S3cret-Pass-word-9', 'pickup_id' => 'Noida', 'is_active' => true]);
    same([200, 'Noida', '201309', true, ['pickups']], [$saved['status'], $saved['data']['settings']['pickup_name'], $saved['data']['settings']['pickup_pincode'], $saved['data']['is_ready'], $partner->calls]);
    $token = Partners::secrets('shiprocket')['webhook_token'];
    same([1, $token], [preg_match('/^[0-9a-f]{40}$/', $token), $saved['data']['webhook']['token']]);
    check(!str_contains($saved['response']->content(), 'S3cret-Pass-word-9'), 'not in the answer');

    same([200, 'S3cret-Pass-word-9'], [$save(['email' => 'api@shop.test', 'secret' => '', 'is_active' => true])['status'], Partners::secrets('shiprocket')['secret']], 'blank keeps the stored one');
    same([422, $token], [$save(['email' => 'other@shop.test', 'secret' => '', 'is_active' => true])['status'], Partners::secrets('shiprocket')['webhook_token']], 'but not for another address');
    same('Noida', Partners::config('shiprocket')['pickup_id'], 'a field that is not sent stays');
    same(422, $save(['pickup_id' => 'Pune', 'is_active' => true])['status'], 'an address the partner does not have');
    $partner->silence = new CourierException('Shiprocket does not answer.', 'temporary');
    same([409, 'Shiprocket does not answer.'], [($answer = $save(['email' => 'new@shop.test', 'secret' => 'x', 'pickup_id' => 'Noida', 'is_active' => true]))['status'], $answer['error']['message']]);
    $partner->silence = null;
    same('api@shop.test', Partners::config('shiprocket')['email']);
    same(200, $save(['is_active' => false])['status']);
    same(['Shiprocket is switched off.', false], [Partners::missing('shiprocket'), $owner->send('GET', '/admin/shipping/partners')['data']['partners'][0]['is_ready']]);
    $save(['is_active' => true]);

    $check = $owner->send('POST', '/admin/shipping/partners/shiprocket/check', []);
    same([true, 'Noida'], [$check['data']['ok'], $check['data']['pickups'][0]['id']]);
    same(true, Integrations::row('shiprocket')['check']['ok']);
    $partner->silence = new CourierException('Wrong password.', 'account');
    $owner->send('POST', '/admin/shipping/partners/shiprocket/check', ['email' => 'api@shop.test', 'secret' => 'another']);
    same(true, Integrations::row('shiprocket')['check']['ok'], 'other keys say nothing about the stored ones');
    $owner->send('POST', '/admin/shipping/partners/shiprocket/check', []);
    same(true, Settings::admin()['integrations']['couriers']['shiprocket']['is_refused']);
    $partner->silence = null;

    $shown = $admin->send('GET', '/admin/shipping/partners');
    same([null, false], [$shown['data']['partners'][0]['webhook']['token'], str_contains($shown['response']->content(), $token)]);
    foreach ([$owner->send('GET', '/admin/shipping/partners'), $owner->send('GET', '/admin/settings'), $admin->send('GET', '/admin/settings'), $owner->send('GET', '/store/settings')] as $answer) {
        check(!str_contains($answer['response']->content(), 'S3cret'), 'no key in any answer');
    }
    check(!str_contains(writtenDown(), 'S3cret-Pass-word-9') && !str_contains(json_encode(Db::all('SELECT * FROM audit_logs')), $token), 'no key in logs, audit or in clear in the database');
    same(404, $save(['is_active' => true], 'dhl')['status']);
});

test('keys stay while parcels are followed with them, and so does the mode', static function () use ($book): void {
    $owner = signIn('super_admin');
    fakePartner('shadowfax', ['mode' => 'live'])->rates = [];
    [$order] = parcelOrder();
    same(200, $book($order, ['partner' => 'shadowfax', 'courier_id' => null])['status']);
    same(409, $owner->send('DELETE', '/admin/shipping/partners/shadowfax')['status']);
    same(409, $owner->send('PUT', '/admin/shipping/partners/shadowfax', ['mode' => 'test', 'secret' => 'test-token', 'is_active' => true])['status']);
    same(200, $owner->send('PUT', '/admin/shipping/partners/shadowfax', ['is_active' => false])['status']);
    makeDue($order);
    same(1, Following::run(5), 'switched off, but still followed');
});

test('the list: filters, counts, search', static function () use ($staff): void {
    $all = $staff->send('GET', '/admin/courier-bookings');
    $counts = $all['meta']['status_counts'];
    same(Db::value('SELECT COUNT(*) FROM courier_bookings'), $counts['all']);
    foreach (['open', 'attention', 'refused', 'cancelled'] as $status) {
        same($counts[$status], $staff->send('GET', "/admin/courier-bookings?status=$status")['meta']['total'], $status);
    }
    $row = $all['data'][0];
    same(1, $staff->send('GET', "/admin/courier-bookings?q={$row['awb']}")['meta']['total']);
    same($staff->send('GET', '/admin/courier-bookings?partner=shadowfax')['meta']['total'], Db::value("SELECT COUNT(*) FROM courier_bookings WHERE partner = 'shadowfax'"));
});

/** The answers of several processes that book the same order at once. @return list<int> */
function bookInProcesses(Browser $staff, int $order, string $log, int $count, bool $ends = false): array
{
    $job = base64_encode(json_encode(['at' => microtime(true) + 1.2, 'log' => $log, 'ends' => $ends, 'cookies' => $staff->cookies, 'path' => "/admin/orders/$order/courier/book", 'body' => ['partner' => 'shiprocket', 'courier_id' => '10', 'pickup_date' => null] + BOX]));
    $running = [];
    for ($i = 0; $i < $count; $i++) {
        $process = proc_open([PHP_BINARY, __DIR__ . '/courier_worker.php', $job], [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
        $running[] = [$process, $pipes];
    }
    return array_map(static function (array $entry): int {
        [$process, $pipes] = $entry;
        $output = stream_get_contents($pipes[1]) . stream_get_contents($pipes[2]);
        proc_close($process);
        return (int) $output;
    }, $running);
}
