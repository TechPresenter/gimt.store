<?php
declare(strict_types=1);

namespace Gimt\Courier\Partners;

use Gimt\Courier\State;

/**
 * What the states of Shipway mean, from its API documentation and the scripts of its panel. It sends short codes, long
 * codes, reason codes and texts of the couriers in the same field.
 */
final class ShipwayCodes
{
    /** Values of State => codes and texts, as key() writes them. */
    private const STATES = [
        'booked' => [
            'SCH', 'SHIPMENT BOOKED', 'AWB ASSIGNED', 'LABEL GENERATED', 'MANIFEST GENERATED', 'FULFILLED', 'READY FOR PICKUP', 'PICKUP GENERATED', 'PICKUP QUEUED', 'PICKUP RESCHEDULED',
            'OFP', 'OUT FOR PICKUP', 'PKF', 'RPF', 'PICKUP FAILED', 'PICKUP EXCEPTION', 'PICKUP ERROR',
            'PCAN', 'PICKUP CANCELLED', // only the visit of the courier: the parcel is still booked
        ],
        'picked_up' => ['PKP', 'PICKED UP'],
        'in_transit' => ['INT', 'IN TRANSIT', 'SHIPPED', 'RAD', 'MISROUTED'],
        'out_for_delivery' => ['OOD', 'OFD', 'OUT FOR DELIVERY'],
        'delivered' => ['DEL', 'DELIVERED'],
        'failed' => ['UND', 'NDR', 'UNDELIVERED'],
        'returned' => ['RTD', 'RTO DELIVERED'],
        'cancelled' => ['CAN', 'CANCELLED'],
        'lost' => ['LOST', 'SHIPMENT LOST', 'DMG', 'DAMAGED', 'DESTROYED', 'DISPOSED OFF'],
    ];
    /** Known, and nothing the shop has to act on. */
    private const QUIET = ['', '0', 'NFI', 'NFIDS', 'ONH', 'HOLD', 'OTH', 'ROTH'];
    /** For short codes that come without a text. */
    private const NAMES = [
        'SCH' => 'Shipment booked', 'NFI' => 'No information yet', 'OFP' => 'Out for pickup', 'PKF' => 'Pickup failed', 'RPF' => 'Pickup failed', 'PCAN' => 'Pickup cancelled', 'PKP' => 'Picked up',
        'INT' => 'In transit', 'RAD' => 'In the town of the customer', 'OOD' => 'Out for delivery', 'OFD' => 'Out for delivery', 'DEL' => 'Delivered', 'UND' => 'Not delivered', 'NDR' => 'Not delivered',
        'CAN' => 'Cancelled', 'ONH' => 'On hold', 'OTH' => 'Others', 'ROTH' => 'Others', 'DMG' => 'Damaged', 'RTO' => 'Coming back', 'RTOUND' => 'Coming back, not handed over yet', 'RTD' => 'Back at the shop',
    ];

    private const ATTEMPTS = [
        '22' => 'the address is not correct', '23' => 'an attempt was made', '24' => 'the delivery is pending', '25' => 'the premises were closed',
        'CRTA' => 'the customer refused the parcel', 'CNA' => 'nobody was there', 'PNR' => 'the cash was not ready', 'ODA' => 'the address is outside the delivery area', 'DEX' => 'something came between',
        'DRE' => 'it was moved to another day', 'FDR' => 'the customer wants it on another day', 'CROV' => 'an attempt was made',
    ];
    private const DELAYS = ['NWI' => 'problem in the network of the courier', 'DNB' => 'delivery on the next day', 'SMD' => 'delivery later than planned'];
    private const WARNINGS = [
        'PKF' => self::NO_PICKUP, 'RPF' => self::NO_PICKUP, 'PICKUP FAILED' => self::NO_PICKUP, 'PICKUP EXCEPTION' => self::NO_PICKUP, 'PICKUP ERROR' => self::NO_PICKUP,
        'PCAN' => self::PICKUP_CANCELLED, 'PICKUP CANCELLED' => self::PICKUP_CANCELLED,
        'CANCELLATION REQUESTED' => 'Shipway was asked to cancel this parcel but has not done it yet. Do not hand it over.',
        'MISROUTED' => 'The parcel went the wrong way. It is still moving.',
        'DMG' => self::DAMAGED, 'DAMAGED' => self::DAMAGED, 'DESTROYED' => self::DAMAGED, 'DISPOSED OFF' => self::DAMAGED,
        'RTOUND' => self::NOT_BACK, 'RTO NDR' => self::NOT_BACK, 'RTO UNDELIVERED' => self::NOT_BACK,
    ];
    private const NO_PICKUP = 'The pickup failed. Keep the parcel ready and look at the pickup in the Shipway panel.';
    private const PICKUP_CANCELLED = 'The pickup was cancelled. If the parcel still has to go, ask for a new pickup.';
    private const DAMAGED = 'The parcel is damaged or destroyed. Ask Shipway what happened.';
    private const NOT_BACK = 'The courier could not hand the parcel back to your shop. Ask Shipway for another attempt.';

    /** Codes that end in the number of a reason: SHNDR6. */
    private const NUMBERED = [
        'SHPFR' => ['The pickup failed', [
            'other reason', 'nobody was at the shop or answered the phone', 'the address of the shop is not complete', 'the parcel was not ready', 'the vehicle had no room', 'the parcel does not follow the rules of the courier',
            'the shop cancelled it', 'the shop wants it later', 'the AWB was rejected', 'it was asked for twice', 'the courier did not come', 'the courier does not serve the address of the shop',
            'dangerous goods', 'the packaging is not good enough', 'it is a return', 'the parcel was given to another courier', 'the shop was closed', 'the bar code cannot be read', 'the shop was closed', 'COVID',
            'the request is too old', 'only a part was collected', 'the courier was not let in', 'the customer wants the refund first', 'the shop refused, confirmed with an OTP', 'the courier did not come',
        ]],
        'SHNDR' => ['The delivery failed', [
            1 => 'nobody answered', 'the address is wrong', 'the cash was not ready', 'the customer wants it on another day', 'the customer wants to collect it', 'the customer refused the parcel', 'the courier tries again by itself',
            'the premises were closed', 'other reason', 'the courier was not let in', 'the address is outside the delivery area', 'dispute about the payment, the number of pieces, the bill or the OTP', 'the courier tries again on the next day',
            'the customer wants to open the parcel first', 'the customer had no ID card', 'the customer was not there', 'COVID', 'the customer refused the parcel, confirmed with an OTP', 'the customer refused the parcel, confirmed on the phone',
            'the courier did not come', 'the item to be exchanged was not ready', 'the order looks doubtful',
        ]],
        'RTONDR' => ['The courier could not hand the parcel back to your shop', [
            1 => 'the shop wants to open it first', 'the premises were closed', 'nobody answered or the address was not found', 'the address is not correct', 'the shop refused it', 'other reason', 'the address is wrong',
            'it is damaged or something is missing', 'the content is missing', 'the invoice is missing', 'nobody answered', 'nobody was there', 'the shop wants it on another day', 'the shop wants to collect it',
            'the courier was not let in', 'there is a dispute', 'nobody had an ID card', 'COVID', 'the shop refused it, confirmed with an OTP', 'the courier comes on the next working day', 'the courier does not serve the address of the shop',
        ]],
    ];

    /** @param string $words a code or the text of a scan; null = nothing the shop has to act on, or nobody has explained it */
    public static function state(string $words): ?State
    {
        $key = self::key($words);
        foreach (self::STATES as $state => $known) {
            if (in_array($key, $known, true)) {
                return State::from($state);
            }
        }
        return match (true) {
            // Only RTD is back at the shop. RTO_OFD, for example, is out for delivery to the shop, not to the customer.
            preg_match('/\bRTO/', $key) === 1 => State::ComingBack,
            isset(self::ATTEMPTS[$key]), str_starts_with($key, 'SHNDR') => State::Failed,
            str_starts_with($key, 'SHPFR') => State::Booked,
            preg_match('/\bHUB\b/', $key) === 1 => State::InTransit,
            default => null,
        };
    }

    public static function isKnown(string $code): bool
    {
        return self::state($code) !== null || self::warning($code) !== null || in_array(self::key($code), self::QUIET, true);
    }

    /** What staff should know or do. */
    public static function warning(string $code): ?string
    {
        $key = self::key($code);
        if (preg_match('/^(SHPFR|SHNDR|RTONDR)(\d+)$/', $key, $m) === 1) {
            [$what, $reasons] = self::NUMBERED[$m[1]];
            return "$what: " . ($reasons[(int) $m[2]] ?? "reason $m[2]") . '.';
        }
        return match (true) {
            isset(self::ATTEMPTS[$key]) => 'The delivery failed: ' . self::ATTEMPTS[$key] . '.',
            isset(self::DELAYS[$key]) => 'The courier reports a delay: ' . self::DELAYS[$key] . '.',
            default => self::WARNINGS[$key] ?? null,
        };
    }

    /** Words for a code that comes without a text. */
    public static function name(string $code): string
    {
        return self::NAMES[self::key($code)] ?? self::warning($code) ?? $code;
    }

    /** RTO_IN_TRANSIT and "RTO In Transit" are the same; some reason codes have two letters swapped. */
    private static function key(string $words): string
    {
        return strtr(strtoupper(trim($words)), ['_' => ' ', 'SHPRF' => 'SHPFR', 'CANCELED' => 'CANCELLED']);
    }
}
