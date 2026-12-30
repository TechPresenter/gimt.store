<?php
declare(strict_types=1);

namespace Gimt\Courier;

use Closure;

/**
 * A company that collects and delivers parcels. An adapter only talks to its company: it never touches orders or the
 * database. What it learns while booking it hands to $save at once, so nothing that costs money is forgotten when a later
 * step fails.
 *
 * $save takes columns of courier_bookings: partner_order_id, partner_shipment_id, courier_id, courier_name, awb,
 * tracking_url, label_url, charge (paise), pickup_at (Y-m-d H:i:s), eta (Y-m-d).
 * $booking is a row of courier_bookings.
 */
interface Partner
{
    /**
     * Do the keys work? Only reads. Never throws.
     *
     * @return array{ok: bool, message: string}
     */
    public function check(): array;

    /**
     * Pickup addresses saved at the partner; [] for a partner that gets the address with every parcel.
     *
     * @return list<array{id: string, name: string, address: string, pincode: string, is_default: bool}>
     * @throws CourierException
     */
    public function pickups(): array;

    /**
     * Couriers that take this parcel, cheapest first. [] = nobody delivers there.
     *
     * @return list<array{courier_id: ?string, courier_name: string, price: ?int, days: ?int, note: ?string}> price in paise
     * @throws CourierException
     */
    public function rates(Parcel $parcel): array;

    /**
     * Books the parcel. Returns only when it has an AWB, which $save has got by then. When the company takes the order but
     * gives no AWB, the adapter removes that order again as far as it can and throws "refused" or "account".
     *
     * @param ?string $courierId from rates(); null = the partner chooses
     * @param Closure(array<string, mixed>): void $save
     * @throws CourierException isUnclear when it may have been booked all the same
     */
    public function book(Parcel $parcel, ?string $courierId, Closure $save): void;

    /**
     * After an unclear answer: was it booked? Never books anything itself.
     *
     * @param Closure(array<string, mixed>): void $save
     * @return bool false = certainly not booked
     * @throws CourierException when that is still unknown
     */
    public function recover(array $booking, Closure $save): bool;

    /**
     * Asks the courier to come. Safe to call again.
     *
     * @param ?string $date Y-m-d; null = the next possible day
     * @param Closure(array<string, mixed>): void $save
     * @return ?string a note for staff
     * @throws CourierException
     */
    public function requestPickup(array $booking, ?string $date, Closure $save): ?string;

    /**
     * Address of the label as PDF. null = this partner gives it only once.
     *
     * @throws CourierException
     */
    public function labelUrl(array $booking): ?string;

    /** May the server fetch a label from this host? */
    public function isLabelHost(string $host): bool;

    /**
     * Cancels a parcel the courier has not collected.
     *
     * @return array{is_done: bool, note: ?string} is_done false = asked for; tracking tells when it is cancelled
     * @throws CourierException
     */
    public function cancel(array $booking): array;

    /**
     * @param list<string> $awbs at most MAX_TRACKED
     * @return array<string, Tracking> by AWB; one that the partner does not know is missing
     * @throws CourierException
     */
    public function track(array $awbs): array;

    /** The AWB a webhook is about; null when it is a test or something else. */
    public function awbOf(array $payload): ?string;

    /** Page where the customer can follow the parcel; null when only track() tells it. */
    public function trackingUrl(string $awb): ?string;

    /** Bookings go to a test system: nobody comes and nothing is charged. */
    public function isTest(): bool;

    public const MAX_TRACKED = 50;
}
