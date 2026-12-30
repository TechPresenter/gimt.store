<?php
declare(strict_types=1);

namespace Gimt\Courier;

use Closure;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Logger;
use Gimt\Security\Security;
use Gimt\Seo\Tables;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Orders\Shipments;
use Gimt\Support\Money;
use Gimt\Support\Notifier;
use Gimt\Support\Settings;
use Throwable;

/**
 * Books parcels with a shipping partner and cancels them. A booking costs money and brings somebody to the door, so:
 *
 * - an order has one open booking at most (locked order, unique key open_order_id);
 * - it is written down before the partner is asked, and everything the partner says at once;
 * - without a clear answer nothing is sent again: recover() asks what became of it.
 *
 * Partners are only asked outside transactions. Locks are taken in this order: order, then booking.
 */
final class Bookings
{
    /** The partner has not said yet whether it has the parcel. */
    public const ASKED = ['booking', 'unclear'];
    /** Seconds until the partner is asked about a parcel: usually, and what became of a booking or a cancellation. */
    public const NEXT_CHECK = 10_800;
    private const FIRST_LOOK = 60;
    private const AFTER_CANCEL = 900;
    /** After so many seconds the process that was booking has certainly ended. */
    public const BOOKING_SECONDS = 180;
    /** After this time staff may close a booking about which the partner says nothing. */
    private const SILENCE_SECONDS = 86_400;
    /** What an adapter may write, with the longest text. */
    private const COLUMNS = [
        'partner_order_id' => 40, 'partner_shipment_id' => 40, 'courier_id' => 20, 'courier_name' => 80, 'awb' => 40,
        'tracking_url' => 300, 'label_url' => 500, 'charge' => null, 'pickup_at' => null, 'eta' => null,
    ];

    // ── Reading ─────────────────────────────────────────────

    public static function find(int $id): array
    {
        return Db::one('SELECT * FROM courier_bookings WHERE id = ?', [$id]) ?? throw ApiException::notFound('This booking no longer exists.');
    }

    /** The booking of an order that has not come to its end. */
    public static function open(int $orderId): ?array
    {
        return Tables::has('courier_bookings') ? Db::one('SELECT * FROM courier_bookings WHERE open_order_id = ?', [$orderId]) : null;
    }

    /** Why no parcel can be booked for this order now; null = it can. */
    public static function problem(array $order, bool $isTestPartner): ?string
    {
        $open = self::open($order['id']);
        return $open === null ? OrderParcel::problem($order, $isTestPartner) : 'A parcel for this order is already booked with ' . Partners::label($open['partner']) . '.';
    }

    /**
     * The partner, ready to take a parcel of this order.
     *
     * @throws ApiException conflict with the reason
     */
    public static function partnerFor(array $order, string $name): Partner
    {
        $missing = Partners::missing($name);
        if ($missing !== null) {
            throw ApiException::conflict(Partners::label($name) . " is not ready: $missing");
        }
        $partner = self::ask(static fn (): Partner => Partners::get($name));
        $problem = self::problem($order, $partner->isTest());
        return $problem === null ? $partner : throw ApiException::conflict($problem);
    }

    /** Can staff cancel it, or close it here because the partner no longer says anything? */
    public static function canCancel(array $booking): bool
    {
        return $booking['status'] === 'booked'
            || (in_array($booking['status'], self::ASKED, true) && self::isSilent($booking))
            || ($booking['status'] === 'cancelling' && $booking['next_check_at'] === null);
    }

    /** Has the partner been silent for so long that somebody has to look for the parcel there? */
    private static function isSilent(array $booking): bool
    {
        return $booking['next_check_at'] === null || (in_array($booking['status'], self::ASKED, true) && strtotime($booking['created_at']) < time() - self::SILENCE_SECONDS);
    }

    /** A booking in the test system of a partner says nothing about a real order. */
    public static function movesOrder(array $order, array $booking): bool
    {
        return !$booking['is_test'] || $order['is_test'];
    }

    // ── Booking ─────────────────────────────────────────────

    /**
     * @param ?string $courierId from Rates; null = the partner chooses
     * @param array{weight_grams: int, length_cm: int, breadth_cm: int, height_cm: int} $size
     * @param ?string $pickupDate Y-m-d; null = the next possible day
     * @return array the booking: booked, refused (the reason is its problem) or unclear
     * @throws ApiException conflict when nothing was sent to the partner
     */
    public static function book(array $order, string $name, ?string $courierId, array $size, ?string $pickupDate, int $staffId): array
    {
        $partner = self::partnerFor($order, $name);
        // The browser may go away, the booking must come to its end.
        ignore_user_abort(true);
        set_time_limit(self::BOOKING_SECONDS);
        $rate = self::rate($name, $order, $courierId, $size);
        [$id, $parcel] = Db::tx(static function () use ($order, $name, $courierId, $size, $staffId, $rate): array {
            $order = OrderService::lock($order['id']);
            $partner = self::partnerFor($order, $name); // somebody else may have booked meanwhile
            $attempt = 1 + Db::value('SELECT COUNT(*) FROM courier_bookings WHERE order_id = ?', [$order['id']]);
            $parcel = OrderParcel::build($order, preg_replace('/[^A-Za-z0-9-]+/', '-', $order['order_number']) . "-$attempt", $size);
            $booking = [
                'order_id' => $order['id'],
                'open_order_id' => $order['id'],
                'partner' => $name,
                'reference' => $parcel->reference,
                'courier_id' => $courierId,
                'courier_name' => $rate['courier_name'] ?? null,
                'charge' => isset($rate['price']) ? Money::decimal($rate['price']) : null,
                'cod_amount' => Money::decimal($parcel->codAmount),
                'is_test' => $partner->isTest(),
                'next_check_at' => date('Y-m-d H:i:s', time() + self::BOOKING_SECONDS),
                'created_by' => $staffId,
            ] + $size;
            $id = Db::insert('courier_bookings', $booking);
            if ($order['status'] === 'processing' && self::movesOrder($order, $booking)) {
                OrderService::transition($order['id'], 'packed', null, $staffId, notify: false); // from now on the customer cannot cancel
            }
            self::note($order['id'], 'Booking sent to ' . Partners::label($name) . '.', $staffId);
            return [$id, $parcel];
        });
        try {
            self::alone($id, static fn () => $partner->book($parcel, $courierId, self::saver($id)));
            $failure = self::find($id)['awb'] === null ? self::unclear($name) : null;
        } catch (CourierException $e) {
            $failure = $e;
        } catch (Throwable $e) {
            Logger::exception($e, ['booking' => $id]);
            $failure = self::unclear($name);
        }
        if ($failure === null) {
            self::confirm($id, $pickupDate);
        } elseif ($failure->isUnclear) {
            Db::exec("UPDATE courier_bookings SET status = 'unclear', problem = ?, next_check_at = NOW() + INTERVAL ? SECOND WHERE id = ? AND status = 'booking'", [self::cut($failure->getMessage()), self::FIRST_LOOK, $id]);
        } else {
            self::refuse($id, $failure->getMessage());
        }
        return self::find($id);
    }

    /**
     * What became of a booking without an answer?
     *
     * @throws CourierException when that is still unknown
     */
    public static function recover(array $booking): void
    {
        $id = $booking['id'];
        $isBooked = self::alone($id, static function () use ($id): ?bool {
            $booking = self::find($id); // whoever was at work until now may have found it, or saved its AWB
            return in_array($booking['status'], self::ASKED, true) ? Partners::get($booking['partner'])->recover($booking, self::saver($id)) : null;
        });
        if ($isBooked === null) {
            return;
        }
        if (!$isBooked) {
            $label = Partners::label($booking['partner']);
            if (self::refuse($id, "$label does not have this parcel: nothing was booked.")) {
                $number = Db::value("SELECT order_number FROM orders WHERE id = ? AND status <> 'cancelled'", [$booking['order_id']]);
                $number === null || Notifier::add('order', "No parcel was booked for $number", "$label has none. Please book it again.", "/admin/orders/{$booking['order_id']}");
            }
        } elseif (self::find($id)['awb'] === null) {
            throw self::unclear($booking['partner']);
        } else {
            self::confirm($id, null);
        }
    }

    // ── What staff do with a booking ────────────────────────

    /** Cancels a parcel the courier has not collected. The order stays packed. $staffId null = its order was cancelled. */
    public static function cancel(int $id, ?int $staffId): void
    {
        $booking = self::find($id);
        $label = Partners::label($booking['partner']);
        if (!self::canCancel($booking)) {
            throw ApiException::conflict(match (true) {
                in_array($booking['status'], self::ASKED, true) => "$label has not said yet whether it has this parcel. The shop keeps asking.",
                $booking['status'] === 'cancelling' => "$label has already been asked to cancel this parcel.",
                default => 'This parcel can no longer be cancelled here.',
            });
        }
        // Without an answer for so long, somebody has to look into the panel of the partner anyway.
        [$isDone, $note] = [true, "Closed here only, because $label did not confirm it. Look for {$booking['reference']} in the panel of $label and cancel it there."];
        try {
            if ($booking['awb'] !== null && $booking['status'] !== 'cancelling') {
                ['is_done' => $isDone, 'note' => $note] = Partners::get($booking['partner'])->cancel($booking);
            }
        } catch (CourierException $e) {
            if (!self::isSilent($booking)) {
                // It may be cancelled all the same, or the courier has just collected it: tracking tells.
                Db::exec('UPDATE courier_bookings SET next_check_at = NOW() + INTERVAL ? SECOND WHERE id = ? AND closed_at IS NULL', [self::FIRST_LOOK, $id]);
                throw ApiException::conflict($e->getMessage());
            }
        }
        self::locked($id, static function (array $order, array $booking) use ($staffId, $isDone, $note, $label): void {
            if (!in_array($booking['status'], [...self::ASKED, 'booked', 'cancelling'], true) || ($booking['status'] === 'cancelling' && !$isDone)) {
                return; // tracking or somebody else was faster
            }
            if (!$isDone) {
                Db::update('courier_bookings', ['status' => 'cancelling', 'problem' => self::cut($note), 'next_check_at' => date('Y-m-d H:i:s', time() + self::AFTER_CANCEL)], ['id' => $booking['id']]);
                self::note($order['id'], "$label was asked to cancel the parcel.", $staffId);
                return;
            }
            Db::update('courier_bookings', self::end('cancelled', $note), ['id' => $booking['id']]);
            self::note($order['id'], "Booking with $label cancelled.", $staffId);
            self::takeBack($order, $booking, $staffId);
        });
    }

    /** Asks the courier to come. @param ?string $date Y-m-d; null = the next possible day */
    public static function requestPickup(int $id, ?string $date): void
    {
        $booking = self::find($id);
        if ($booking['status'] !== 'booked') {
            throw ApiException::conflict('No pickup is needed for this parcel.');
        }
        $note = self::ask(static fn (): ?string => Partners::get($booking['partner'])->requestPickup($booking, $date, self::saver($id)));
        Db::update('courier_bookings', ['problem' => self::cut($note)], ['id' => $id, 'status' => 'booked']);
    }

    /** The courier has the parcel, although the partner has not said so yet. */
    public static function markShipped(int $id, int $staffId): void
    {
        self::locked($id, static function (array $order, array $booking) use ($staffId): void {
            if ($booking['status'] !== 'booked' || !self::canShip($order, $booking)) {
                throw ApiException::conflict('This order cannot be marked as shipped now.');
            }
            self::ship($order, $booking, $staffId);
        });
    }

    // ── What happens around a booking ───────────────────────

    /** The order was cancelled: its parcel must not leave. Staff hear about it when it still can. */
    public static function withdraw(int $orderId): void
    {
        $booking = self::open($orderId);
        if ($booking === null) {
            return;
        }
        if ($booking['status'] === 'unclear') { // confirm() comes back to it
            Db::update('courier_bookings', ['next_check_at' => date('Y-m-d H:i:s')], ['id' => $booking['id']]);
        }
        if ($booking['status'] !== 'booked') {
            return;
        }
        try {
            self::cancel($booking['id'], null);
            $news = self::find($booking['id'])['problem'];
        } catch (ApiException $e) {
            $news = "The parcel is not cancelled: {$e->getMessage()}";
        }
        if ($news !== null) {
            $number = Db::value('SELECT order_number FROM orders WHERE id = ?', [$orderId]);
            Notifier::daily('order', "Do not hand over the parcel of $number", "The order was cancelled. $news", "/admin/orders/$orderId");
        }
    }

    /** Staff have the parcel of this shipment back in their hands, whatever the partner says. */
    public static function isBack(int $shipmentId): void
    {
        if (Tables::has('courier_bookings')) {
            Db::exec("UPDATE courier_bookings SET status = 'returned', open_order_id = NULL, next_check_at = NULL, closed_at = NOW() WHERE shipment_id = ? AND closed_at IS NULL", [$shipmentId]);
        }
    }

    // ── For this module ─────────────────────────────────────

    /** Runs $change(order, booking) with both rows locked. */
    public static function locked(int $id, Closure $change): mixed
    {
        return Db::tx(static function () use ($id, $change): mixed {
            $order = OrderService::lock(self::find($id)['order_id']);
            return $change($order, Db::one('SELECT * FROM courier_bookings WHERE id = ? FOR UPDATE', [$id]));
        });
    }

    /** Can this booking make its order "shipped"? Only once, and not after staff have moved the order by hand. */
    public static function canShip(array $order, array $booking): bool
    {
        return $order['status'] === 'packed' && $booking['shipment_id'] === null && self::movesOrder($order, $booking);
    }

    /** The parcel leaves: the order becomes "shipped" and the customer gets the tracking number. @return int the shipment */
    public static function ship(array $order, array $booking, ?int $staffId): int
    {
        $shipmentId = OrderService::ship($order['id'], [
            'courier' => $booking['courier_name'] ?? Partners::label($booking['partner']),
            'tracking_number' => $booking['awb'],
            'tracking_url' => $booking['tracking_url'],
            'eta' => $booking['eta'],
        ], $staffId);
        Db::update('courier_bookings', ['shipment_id' => $shipmentId], ['id' => $booking['id']]);
        return $shipmentId;
    }

    /** The parcel is cancelled and never left. Does its order count as shipped already, it is packed again. */
    public static function takeBack(array $order, array $booking, ?int $staffId): void
    {
        if ($booking['shipment_id'] !== null && $order['status'] === 'shipped') {
            Shipments::takeBack($order, $booking['shipment_id'], $staffId);
        }
    }

    /** Columns of a booking that has come to its end. */
    public static function end(string $status, ?string $problem = null): array
    {
        return ['status' => $status, 'open_order_id' => null, 'next_check_at' => null, 'closed_at' => date('Y-m-d H:i:s'), 'problem' => self::cut($problem)];
    }

    public static function cut(?string $text, int $length = 500): ?string
    {
        return $text === null || $text === '' ? null : mb_substr($text, 0, $length);
    }

    // ── Internals ───────────────────────────────────────────

    /** The partner has the parcel. Does nothing when somebody else has already found that out. */
    private static function confirm(int $id, ?string $pickupDate): void
    {
        $isWanted = self::locked($id, static function (array $order, array $booking): ?bool {
            if (!in_array($booking['status'], self::ASKED, true)) {
                return null;
            }
            $label = Partners::label($booking['partner']);
            $isWanted = $order['status'] !== 'cancelled';
            Db::update('courier_bookings', [
                'status' => 'booked',
                'booked_at' => date('Y-m-d H:i:s'),
                'next_check_at' => date('Y-m-d H:i:s', time() + self::NEXT_CHECK),
                'failures' => 0,
                // Stays when this process ends before it has asked for the pickup.
                'problem' => $isWanted && Partners::hasPickups($booking['partner']) ? 'No pickup is ordered yet, so nobody comes for this parcel.' : null,
                'tracking_url' => $booking['tracking_url'] ?? Partners::get($booking['partner'])->trackingUrl($booking['awb']),
            ], ['id' => $booking['id']]);
            self::note($order['id'], "Parcel booked with $label" . (in_array($booking['courier_name'], [null, $label], true) ? '' : " ({$booking['courier_name']})") . ", tracking number {$booking['awb']}.", $booking['created_by']);
            return $isWanted;
        });
        if ($isWanted === null) {
            return;
        }
        if (!$isWanted) {
            self::withdraw(self::find($id)['order_id']);
            return;
        }
        try {
            self::requestPickup($id, $pickupDate);
        } catch (ApiException $e) {
            Db::exec("UPDATE courier_bookings SET problem = ? WHERE id = ? AND status = 'booked'", [self::cut("The pickup is not confirmed: {$e->getMessage()}"), $id]);
        }
        Labels::fetch(self::find($id)); // some couriers give the label only after the pickup is booked
        if (Settings::get('parcel.ship_when') === 'booked') {
            self::locked($id, static function (array $order, array $booking): void {
                if ($booking['status'] === 'booked' && self::canShip($order, $booking)) {
                    self::ship($order, $booking, $booking['created_by']);
                }
            });
        }
    }

    /** Nothing was booked. @return bool false = somebody else was faster */
    private static function refuse(int $id, string $reason): bool
    {
        return self::locked($id, static function (array $order, array $booking) use ($reason): bool {
            if (!in_array($booking['status'], self::ASKED, true)) {
                return false;
            }
            Db::update('courier_bookings', self::end('refused', $reason), ['id' => $booking['id']]);
            self::note($order['id'], "No parcel was booked: $reason", $booking['created_by']);
            return true;
        });
    }

    /** Name and price of the chosen courier, from what the partner has told this server. */
    private static function rate(string $name, array $order, ?string $courierId, array $size): ?array
    {
        $rates = $courierId === null ? Rates::known($name, $order, $size) : self::ask(static fn (): array => Rates::of($name, $order, $size));
        $rate = array_values(array_filter($rates, static fn (array $rate): bool => $rate['courier_id'] === $courierId))[0] ?? null;
        if ($rate === null && $courierId !== null) {
            throw ApiException::conflict('This courier does not take this parcel any more. Load the couriers again.');
        }
        return $rate;
    }

    /**
     * Only one process at a time books or looks for one parcel. The lock ends with its process, so a booking that is still
     * at work is never taken for one that has crashed.
     */
    private static function alone(int $id, Closure $work): mixed
    {
        if (!Security::lock("parcel-$id")) {
            throw new CourierException('This parcel is being booked at this moment.', 'temporary', isUnclear: true);
        }
        try {
            return $work();
        } finally {
            Security::unlock("parcel-$id");
        }
    }

    /** What the partner tells is written down at once: the next step may fail, but this parcel already costs money. */
    private static function saver(int $id): Closure
    {
        return static function (array $columns) use ($id): void {
            $row = array_intersect_key($columns, self::COLUMNS);
            foreach ($row as $column => $value) {
                $length = self::COLUMNS[$column];
                $row[$column] = match (true) {
                    $value === null, $value === '' => null,
                    $column === 'charge' => Money::decimal($value),
                    $length === null => $value,
                    str_ends_with($column, '_url') => mb_strlen($value) > $length ? null : $value,
                    default => mb_substr((string) $value, 0, $length),
                };
            }
            Db::update('courier_bookings', $row, ['id' => $id]);
        };
    }

    /** Asks a partner; its refusal becomes an answer for the browser. */
    public static function ask(Closure $question): mixed
    {
        try {
            return $question();
        } catch (CourierException $e) {
            throw ApiException::conflict($e->getMessage());
        }
    }

    private static function unclear(string $name): CourierException
    {
        return new CourierException(Partners::label($name) . ' gave no clear answer. The parcel may be booked.', 'temporary', isUnclear: true);
    }

    /** A line in the history of the order that only staff see. */
    private static function note(int $orderId, string $text, ?int $staffId): void
    {
        OrderService::event($orderId, 'courier', $text, $staffId, public: false);
    }
}
