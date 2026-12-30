<?php
declare(strict_types=1);

namespace Gimt\Courier;

/** Where a parcel is, in the words of the shop. Every partner translates its own codes into these. */
enum State: string
{
    /** Has a number (AWB); the courier has not collected it. */
    case Booked = 'booked';
    case PickedUp = 'picked_up';
    case InTransit = 'in_transit';
    case OutForDelivery = 'out_for_delivery';
    case Delivered = 'delivered';
    /** An attempt failed; the courier tries again. */
    case Failed = 'failed';
    /** On its way back to the shop, but not there yet: nothing goes back into stock, nothing is refunded. */
    case ComingBack = 'coming_back';
    /** Back at the shop. */
    case Returned = 'returned';
    case Cancelled = 'cancelled';
    /** Lost, damaged or destroyed: staff decide what happens to the order. */
    case Lost = 'lost';

    public function isFinal(): bool
    {
        return in_array($this, [self::Delivered, self::Returned, self::Cancelled, self::Lost], true);
    }

    /** Has the courier taken it? A failed pickup is Booked, so Failed always means a delivery. */
    public function hasLeft(): bool
    {
        return !in_array($this, [self::Booked, self::Cancelled], true);
    }
}
