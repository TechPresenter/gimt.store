<?php
declare(strict_types=1);

namespace Gimt\Courier\Partners;

use DateTimeImmutable;
use Gimt\Courier\State;
use Gimt\Courier\Tracking;

/**
 * Reads what Shiprocket tells about one parcel. Only the numbers of the shipment status count. The order status has other
 * numbers for the same things, and "current_status" is a text from that list.
 */
final class ShiprocketTracking
{
    public const CANCELLED = '8';
    /** Pickup error and pickup exception: nobody comes until the pickup is asked for again. */
    public const PICKUP_FAILED = ['13', '20'];

    /** State of the shop => shipment status. Numbers that are missing here change nothing. */
    private const STATES = [
        'booked' => [1, 2, 3, 4, 5, 13, 15, 19, 20, 27, 52, 59, 60, 61, 62, 63, 67, 68, 79, 80, 81, 83, 88, 89],
        'picked_up' => [6, 42],
        'in_transit' => [18, 38, 39, 48, 49, 50, 51, 54, 56, 57, 84, 86, 90],
        'out_for_delivery' => [17, 82],
        'delivered' => [7],
        'failed' => [21, 77],
        'coming_back' => [9, 40, 41, 46, 74, 75, 78, 91],
        'returned' => [10, 14],
        'cancelled' => [8, 45],
        'lost' => [12, 24, 25, 44, 87, 93],
    ];
    private const WARNINGS = [
        12 => 'The courier has lost the parcel.',
        13 => 'The pickup is not booked: something went wrong. Ask for it again.',
        20 => 'The courier could not collect the parcel. Ask for the pickup again.',
        23 => 'Only a part of the parcel was delivered. Ask the customer what is missing.',
        24 => 'The parcel was destroyed on the way.',
        25 => 'The parcel was damaged on the way.',
        44 => 'The courier has disposed of the parcel.',
        76 => 'The courier cannot find the parcel at the moment.',
        77 => 'The courier has a problem with the address or the customer. Please call the customer.',
        87 => 'The parcel was destroyed on the way.',
        93 => 'The parcel was lost in a warehouse of Shiprocket.',
    ];
    /** Shiprocket does not say what these mean for the parcel. */
    private const UNEXPLAINED = [11, 26, 43, 47, 55, 71, 72, 73, 91, 94, 95, 96];

    /** @param array $data "tracking_data" of the answer */
    public static function read(string $awb, array $data): Tracking
    {
        $track = $data['shipment_track'][0] ?? [];
        $events = self::events($data['shipment_track_activities'] ?? null);
        $code = self::code($data['shipment_status'] ?? null);
        $error = self::text($data['error'] ?? null);
        if ($code === '' && stripos($error, 'has been cancelled') !== false) {
            $code = self::CANCELLED; // the only case that is told in words alone
        }
        $text = implode(': ', array_unique(array_filter([self::text($track['current_status'] ?? null), $events[0]['text'] ?? ''], 'strlen')));
        if ($text === '') {
            $text = $code === self::CANCELLED ? $error : 'No news from the courier yet.';
        }
        return new Tracking(
            self::state($code),
            $code,
            mb_substr($text, 0, 300),
            self::warning($code, $text, ShiprocketApi::text($track['return_awb_code'] ?? null, 40)),
            substr(self::time($data['etd'] ?? null) ?? '', 0, 10) ?: null,
            Shiprocket::trackingPage($awb),
            $events,
        );
    }

    /** "7", 7 and "7.0" => "7"; "", "NA" and null => "". */
    public static function code(mixed $status): string
    {
        return is_numeric($status) ? (string) (int) $status : '';
    }

    /** Y-m-d H:i:s of a time as Shiprocket writes it; null for "NA", nothing or a date that does not exist. */
    public static function time(mixed $value): ?string
    {
        $text = is_string($value) ? substr($value, 0, 19) . (strlen($value) === 10 ? ' 00:00:00' : '') : '';
        $time = DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $text);
        return $time !== false && $time->format('Y-m-d H:i:s') === $text ? $text : null;
    }

    private static function state(string $code): ?State
    {
        foreach (self::STATES as $state => $codes) {
            if (in_array((int) $code, $codes, true)) {
                return State::from($state);
            }
        }
        return null;
    }

    private static function warning(string $code, string $text, string $returnAwb): ?string
    {
        return match (true) {
            isset(self::WARNINGS[(int) $code]) => self::WARNINGS[(int) $code],
            in_array((int) $code, self::UNEXPLAINED, true) => mb_substr("Shiprocket reports \"$text\". Please look at the parcel in the Shiprocket panel.", 0, 300),
            self::state($code) === State::ComingBack && $returnAwb !== '' => "The parcel comes back under the number $returnAwb.",
            default => null,
        };
    }

    /** @return list<array{code: string, text: string, location: string, at: string, state: ?State}> newest first, as Shiprocket sends them */
    private static function events(mixed $activities): array
    {
        $events = [];
        foreach (is_array($activities) ? $activities : [] as $activity) {
            $at = self::time($activity['date'] ?? null);
            $code = self::code($activity['sr-status'] ?? null);
            $text = self::text($activity['activity'] ?? null) ?: self::text($activity['sr-status-label'] ?? null) ?: self::text($activity['status'] ?? null);
            if ($at !== null && $text !== '') {
                $location = ShiprocketApi::text($activity['location'] ?? null, 120);
                $events[] = ['code' => $code ?: ShiprocketApi::text($activity['status'] ?? null, 40), 'text' => $text, 'location' => $location === 'NA' ? '' : $location, 'at' => $at, 'state' => self::state($code)];
            }
        }
        return $events;
    }

    /** Couriers write the phone number of their driver into these texts. A date with a time is no phone number. */
    private static function text(mixed $value): string
    {
        $phone = '/(?<!\d|\d-)(?!\d{4}-\d\d-\d\d|\d\d-\d\d-\d{4})\+?\d(?:[ ()-]{0,2}\d){9,}/';
        return ShiprocketApi::text(preg_replace($phone, '', ShiprocketApi::text($value, 1000)), 300);
    }
}
