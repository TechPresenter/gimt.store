<?php
declare(strict_types=1);

namespace Gimt\Courier;

use Gimt\Core\Db;
use Gimt\Support\Format;

/** Bookings as the admin panel gets them. */
final class BookingRows
{
    public const COLUMNS = 'b.*, o.order_number, o.contact_name, o.ship_city, o.status AS order_status, o.is_test AS is_test_order';
    public const FROM = 'courier_bookings b JOIN orders o ON o.id = b.order_id';
    public const STATUSES = ['booking', 'unclear', 'refused', 'booked', 'picked_up', 'in_transit', 'out_for_delivery', 'failed', 'coming_back', 'cancelling', 'delivered', 'returned', 'cancelled', 'lost'];
    /** Lists that are no status of their own. A booking that another one has followed needs nobody any more. */
    public const GROUPS = [
        'open' => 'b.open_order_id IS NOT NULL',
        'attention' => "(b.problem IS NOT NULL OR b.status IN ('unclear', 'failed', 'coming_back', 'lost')) AND (b.closed_at IS NULL OR b.closed_at > NOW() - INTERVAL 7 DAY)
            AND NOT EXISTS (SELECT 1 FROM courier_bookings later WHERE later.order_id = b.order_id AND later.id > b.id)",
    ];
    /** Then the label may be printed. */
    private const WITH_LABEL = ['booked', 'picked_up', 'in_transit', 'out_for_delivery', 'failed'];

    /** CourierDesk in admin.ts. @param array $order row of orders */
    public static function desk(array $order): array
    {
        $partners = array_map(static fn (string $name): array => ['name' => $name, 'label' => Partners::label($name)] + array_intersect_key(Partners::state($name), ['is_ready' => 1, 'missing' => 1, 'is_test' => 1]), Partners::NAMES);
        $ready = array_filter($partners, static fn (array $partner): bool => $partner['is_ready']);
        $reason = Bookings::problem($order, in_array(true, array_column($ready, 'is_test'), true)) ?? ($ready === [] ? 'No shipping partner is ready. Set one up under Shipping partners.' : null);
        $bookings = Db::all('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE b.order_id = ? ORDER BY b.id DESC', [$order['id']]);
        $events = [];
        foreach (Db::all('SELECT * FROM courier_events WHERE booking_id IN (' . Db::in($bookings) . ') ORDER BY happened_at DESC, id DESC', array_column($bookings, 'id')) as $event) {
            $events[$event['booking_id']][] = ['text' => $event['text'], 'location' => $event['location'], 'at' => Format::iso($event['happened_at'])];
        }
        return [
            'can_book' => $reason === null,
            'reason' => $reason,
            'partners' => $partners,
            'parcel' => OrderParcel::suggested($order),
            'bookings' => array_map(static fn (array $row): array => self::shape($row) + ['events' => $events[$row['id']] ?? []], $bookings),
        ];
    }

    /** CourierBooking in admin.ts */
    public static function shape(array $row): array
    {
        $isAtWork = $row['status'] === 'booking' && strtotime($row['created_at']) > time() - Bookings::BOOKING_SECONDS;
        $isBooked = $row['status'] === 'booked';
        $hasLabel = in_array($row['status'], self::WITH_LABEL, true);
        return [
            'id' => $row['id'],
            'order_id' => $row['order_id'],
            'order_number' => $row['order_number'],
            'customer_name' => $row['contact_name'],
            'city' => $row['ship_city'],
            'partner' => $row['partner'],
            'partner_label' => Partners::label($row['partner']),
            'courier_name' => $row['courier_name'],
            'status' => $row['status'] === 'booking' && !$isAtWork ? 'unclear' : $row['status'],
            'last_text' => $row['last_text'],
            'problem' => $row['problem'],
            'awb' => $row['awb'],
            'tracking_url' => $row['tracking_url'],
            'has_label' => $hasLabel && $row['label_file'] !== null,
            'label_url' => $hasLabel && $row['label_file'] === null ? $row['label_url'] : null,
            'weight_grams' => $row['weight_grams'],
            'cod_amount' => Format::money($row['cod_amount']),
            'charge' => Format::money($row['charge']),
            'is_test' => (bool) $row['is_test'],
            'pickup_at' => Format::iso($row['pickup_at']),
            'eta' => $row['eta'],
            'booked_at' => Format::iso($row['booked_at']),
            'checked_at' => Format::iso($row['checked_at']),
            'created_at' => Format::iso($row['created_at']),
            'can_cancel' => Bookings::canCancel($row),
            'can_request_pickup' => $isBooked && Partners::hasPickups($row['partner']),
            'can_mark_shipped' => $isBooked && Bookings::canShip(['status' => $row['order_status'], 'is_test' => $row['is_test_order']], $row),
            'can_refresh' => $row['closed_at'] === null && !$isAtWork,
        ];
    }
}
