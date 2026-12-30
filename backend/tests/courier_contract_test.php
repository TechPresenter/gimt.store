<?php
declare(strict_types=1);

require_once __DIR__ . '/courier_fixtures.php';

use Gimt\Courier\Following;
use Gimt\Courier\State;

test('every answer has exactly the shape of its TypeScript interface', static function (): void {
    dispatchFrom();
    $partner = fakePartner();
    fakePartner('shadowfax');
    $owner = signIn('super_admin');
    $send = static fn (string $method, string $path, ?array $body = null): array => $owner->send($method, "/admin$path", $body);
    [$order] = parcelOrder();
    [$plain] = parcelOrder(['status' => 'placed']);
    $empty = $send('GET', "/orders/$order/courier");
    $rates = $send('POST', "/orders/$order/courier/rates", ['partner' => 'shiprocket'] + BOX);
    $booked = $send('POST', "/orders/$order/courier/book", ['partner' => 'shiprocket', 'courier_id' => '20', 'pickup_date' => null] + BOX);
    $id = bookingOf($order)['id'];
    $pickup = $send('POST', "/courier-bookings/$id/pickup", ['date' => date('Y-m-d')]);
    $partner->tells(bookingOf($order)['awb'], State::OutForDelivery, 'With the driver', events: [['2027-01-02 09:00:00', State::PickedUp], ['2027-01-03 09:00:00', State::OutForDelivery]]);
    makeDue($order);
    Following::run(5);
    matchesTypes([
        ['CourierPartners', $send('GET', '/shipping/partners')],
        ['CourierPartner', $send('PUT', '/shipping/partners/shipway', ['email' => 'a@shop.test', 'secret' => 'license-0123456789', 'is_active' => false])],
        ['CourierPartner', $send('DELETE', '/shipping/partners/shipway')],
        ['CourierCheck', $send('POST', '/shipping/partners/shiprocket/check', [])],
        ['CourierDesk', $empty],
        ['CourierRate[]', $rates],
        ['CourierDesk', $booked],
        ['CourierDesk', $pickup],
        ['CourierDesk', $send('GET', "/orders/$order/courier")],
        ['CourierDesk', $send('GET', "/orders/$plain/courier")],
        ['CourierBooking[]', $send('GET', '/courier-bookings'), "PageMeta & { status_counts: Record<A.CourierStatus | 'all' | 'open' | 'attention', number> }"],
        ['AdminSettings', $send('GET', '/settings')],
    ]);
    same(['With the driver', 'With the driver'], array_column($send('GET', "/orders/$order/courier")['data']['bookings'][0]['events'], 'text'));
});
