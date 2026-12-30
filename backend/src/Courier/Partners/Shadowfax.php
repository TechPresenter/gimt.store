<?php
declare(strict_types=1);

namespace Gimt\Courier\Partners;

use Closure;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Core\Http;
use Gimt\Core\Logger;
use Gimt\Courier\CourierException;
use Gimt\Courier\Parcel;
use Gimt\Courier\Partner;
use Gimt\Courier\State;
use Gimt\Courier\Tracking;
use Gimt\Security\Security;
use Gimt\Support\Money;
use Gimt\Support\Settings;
use RuntimeException;

/**
 * Shadowfax over its parcel API; the facts it relies on are in docs/INTEGRATIONS.md. A booked parcel is collected without
 * another request, at the address that comes with it.
 */
final class Shadowfax implements Partner
{
    private const HOSTS = ['live' => 'https://dale.shadowfax.in/api', 'test' => 'https://dale.staging.shadowfax.in/api'];
    private const TIMEOUT = 20;
    private const BOOKING_TIMEOUT = 40;
    private const AWB_LOCK = 'shadowfax-awb';
    /** Long enough for whoever has the lock to ask twice. */
    private const LOCK_SECONDS = 45;
    /** How many numbers to ask for when another booking has the first one. */
    private const MORE_AWBS = 50;
    /** Served by Shadowfax itself for tests: for the check of the token when the shop has no address yet. */
    private const SAMPLE_PINCODE = '560008';

    /** Kinds of delivery, each open for some accounts only. */
    private const COURIERS = ['Regular' => 'Shadowfax', 'Surface' => 'Shadowfax Surface'];
    /** Every part of the way has to be served, and each has its own word for it. */
    private const LEGS = [
        'seller_pickup' => ['Regular' => 'marketplace', 'Surface' => 'surface_mkt'],
        'seller_delivery' => ['Regular' => 'rts', 'Surface' => 'surface_rts'],
        'customer_delivery' => ['Regular' => 'regular', 'Surface' => 'surface'],
    ];
    private const LIMITS = ['name' => 100, 'city' => 50, 'state' => 40];

    /** They stand for a failed pickup before the parcel was collected and for a failed delivery after it. */
    private const ATTEMPTS = ['cid', 'nc', 'na', 'on_hold'];
    private const WARNINGS = [
        'seller_not_contactable' => 'Shadowfax could not reach your shop for the pickup. Check the phone number of the dispatch address and keep the parcel ready.',
        'seller_initiated_delay' => 'The pickup was moved to another day because your shop asked for it.',
        'pickup_not_attempted' => 'Shadowfax did not come for the pickup. Keep the parcel ready, and ask Shadowfax if nobody comes.',
        'pickup_on_hold' => 'Shadowfax has stopped the pickup for now. Ask Shadowfax why.',
        'qc_failed' => 'Shadowfax did not take the parcel: it failed the check at the pickup.',
        'ewb_on_hold' => 'The parcel is waiting for an e-way bill. Ask Shadowfax what is missing.',
        'partially_delivered' => 'Shadowfax says that only a part was delivered. Ask Shadowfax what happened.',
        'rts_nd' => 'Shadowfax could not hand the parcel back to your shop. Ask Shadowfax for another attempt.',
        'rto_nd' => 'Shadowfax could not hand the parcel back to your shop. Ask Shadowfax for another attempt.',
    ];
    /** Known, and nothing the shop has to act on. */
    private const QUIET = ['pending_inscan', 'pincode_updated'];

    private readonly string $token;

    /**
     * @param array{email: string, pickup_id: string, pickup_name: string, pickup_pincode: string, mode: string} $config
     * @param array{secret: string, webhook_token: string} $secrets
     */
    public function __construct(private readonly array $config, #[\SensitiveParameter] array $secrets)
    {
        $this->token = $secrets['secret'];
    }

    public function check(): array
    {
        $own = Settings::dispatch()['pincode'];
        try {
            $isServed = $this->kinds('seller_pickup', $own ?: self::SAMPLE_PINCODE) !== [];
        } catch (CourierException $e) {
            return ['ok' => false, 'message' => $e->getMessage()];
        }
        return ['ok' => true, 'message' => 'Shadowfax accepts this token. ' . match (true) {
            $own !== '' && !$isServed => "But it does not collect parcels at PIN code $own, the dispatch address of your shop.",
            $this->isTest() => 'This is the test mode: nobody comes for the parcels and nothing is charged.',
            default => 'Bookings are real and are paid from your Shadowfax account.',
        }];
    }

    public function pickups(): array
    {
        return [];
    }

    public function rates(Parcel $parcel): array
    {
        $kinds = array_keys(self::COURIERS);
        foreach (array_keys(self::LEGS) as $leg) {
            $isCustomer = $leg === 'customer_delivery';
            $pincode = ($isCustomer ? $parcel->customer : $parcel->sender)['pincode'];
            $kinds = array_intersect($kinds, $this->kinds($leg, $pincode));
            if ($kinds === [] && $isCustomer) {
                return [];
            }
            if ($kinds === []) {
                throw new CourierException("Shadowfax does not serve PIN code $pincode, the dispatch address of your shop.", 'refused');
            }
        }
        return array_map(function (string $kind) use ($parcel): array {
            $price = $kind === 'Regular' ? $this->price($parcel) : null; // the calculator knows no other kind
            return ['courier_id' => $kind, 'courier_name' => self::COURIERS[$kind], 'price' => $price, 'days' => null, 'note' => $price === null ? 'Shadowfax named no price.' : null];
        }, array_values($kinds));
    }

    public function book(Parcel $parcel, ?string $courierId, Closure $save): void
    {
        $order = self::order($parcel, $courierId);
        $awb = $this->takeAwb($save);
        $order['order_details']['awb_number'] = $awb;
        try {
            $answer = $this->ask('POST', '/v3/clients/orders/', $order, isBooking: true);
            // The same request arrived twice: it is refused, but the first one was booked.
            if (($answer['AWB'] ?? null) !== $awb) {
                $answer = $this->accepted($answer);
            }
        } catch (CourierException $e) {
            if (!$e->isUnclear) {
                $save(['awb' => null]);
            }
            throw $e;
        }
        $save($this->booked($answer['data'] ?? null, $awb, $courierId));
    }

    public function recover(array $booking, Closure $save): bool
    {
        $awb = (string) $booking['awb'];
        if ($awb === '') {
            return false; // the number is stored before the parcel is sent to Shadowfax
        }
        $answer = $this->ask('GET', "/v4/clients/orders/$awb/track/");
        $isUnknown = stripos($this->words($answer), 'Invalid AWB') !== false;
        $order = $isUnknown ? [] : self::fields($this->accepted($answer)['order_details'] ?? null);
        if ($isUnknown || ($order['client_order_id'] ?? $booking['reference']) !== $booking['reference']) {
            $save(['awb' => null]);
            return false;
        }
        $save($this->booked($order, $awb, $booking['courier_id']));
        return true;
    }

    public function requestPickup(array $booking, ?string $date, Closure $save): ?string
    {
        return $date === null ? null : 'Shadowfax plans the pickup by itself and takes no day from the shop. Keep the parcel ready.';
    }

    public function labelUrl(array $booking): ?string
    {
        // Always a new address: each works for two days only.
        $answer = $this->accepted($this->ask('POST', '/client/generate_label/', ['awb_number' => $booking['awb'], 'file_type' => 'pdf']));
        $url = self::fields($answer['data'] ?? null)['label_url'] ?? null;
        return is_string($url) && str_starts_with($url, 'https://') ? $url : throw new CourierException('Shadowfax gave no label. Please try again in a moment.', 'temporary');
    }

    public function isLabelHost(string $host): bool
    {
        $host = strtolower($host); // the first one is from the documentation, which gives no list
        return $host === 'storage.googleapis.com' || str_ends_with($host, '.shadowfax.in');
    }

    public function cancel(array $booking): array
    {
        $answer = $this->accepted($this->ask('POST', '/v3/clients/orders/cancel/', ['request_id' => $booking['awb'], 'cancel_remarks' => 'Cancelled by the shop']));
        // Their other words for "yes" are used for a parcel that is already on its way, too.
        $isDone = stripos($this->words($answer), 'pickup request is cancelled') !== false;
        return ['is_done' => $isDone, 'note' => $isDone ? null : 'Shadowfax has noted the cancellation. If the courier already has the parcel, it comes back to your shop.'];
    }

    public function track(array $awbs): array
    {
        $answer = $this->accepted($this->ask('POST', '/v4/clients/bulk_track/', ['awb_numbers' => array_values($awbs)]));
        $found = [];
        foreach (self::rows($answer['data'] ?? null) as $order) {
            $awb = self::awb($order['awb_number'] ?? null);
            if ($awb !== null) {
                $found[$awb] = $this->tracking($order, $awb);
            }
        }
        return $found;
    }

    public function awbOf(array $payload): ?string
    {
        return self::awb($payload['awb_number'] ?? null);
    }

    public function trackingUrl(string $awb): ?string
    {
        return "https://tracker.shadowfax.in/#/awb/$awb";
    }

    public function isTest(): bool
    {
        return $this->config['mode'] !== 'live';
    }

    // ── Booking ─────────────────────────────────────────────

    /** The order as Shadowfax wants it: rupees, grams, and PIN codes as numbers. There is no field for the size of the box. */
    private static function order(Parcel $parcel, ?string $courierId): array
    {
        $customer = self::address($parcel->customer, 'the customer');
        $shop = self::address($parcel->sender, 'your dispatch address');
        return [
            'order_details' => [
                'client_order_id' => $parcel->reference,
                'product_value' => Money::rupees($parcel->value),
                'total_amount' => Money::rupees($parcel->isCod() ? $parcel->codAmount : $parcel->value + $parcel->shipping),
                'payment_mode' => $parcel->isCod() ? 'cod' : 'prepaid',
                'cod_amount' => Money::rupees($parcel->codAmount),
                'actual_weight' => $parcel->weightGrams,
            ] + ($courierId === null ? [] : ['order_service' => $courierId]),
            'customer_details' => $customer + ['state' => $parcel->customer['state']],
            'pickup_details' => ['pickup_type' => 'seller'] + $shop,
            'return_details' => ['return_type' => 'seller'] + $shop,
            'product_details' => array_map(static fn (array $item): array => [
                'sku_name' => $item['name'],
                'sku_id' => mb_substr($item['sku'] ?: $item['name'], 0, 100),
                'price' => Money::rupees($item['price']),
                'additional_details' => ['quantity' => $item['qty']],
            ] + ($item['hsn'] === null ? [] : ['hsn_code' => $item['hsn']]), $parcel->items),
        ];
    }

    private static function address(array $person, string $whose): array
    {
        foreach (self::LIMITS as $field => $max) {
            if (mb_strlen($person[$field]) > $max) {
                throw new CourierException("The $field of $whose is too long for Shadowfax: $max characters at most.", 'refused');
            }
        }
        return [
            'name' => $person['name'],
            'contact' => $person['phone'],
            'address_line_1' => implode(', ', array_filter([$person['line1'], $person['line2']], 'strlen')),
            'city' => $person['city'],
            'pincode' => (int) $person['pincode'],
        ];
    }

    /**
     * Gets the number before the parcel is booked: with it the shop can ask what became of a booking without an answer.
     * Shadowfax hands unused numbers out again, so one that another booking is about to use may come a second time.
     */
    private function takeAwb(Closure $save): string
    {
        if (!Security::lock(self::AWB_LOCK, self::LOCK_SECONDS)) {
            throw new CourierException('Other parcels are being booked with Shadowfax at this moment. Please try again.', 'temporary');
        }
        try {
            foreach ([1, self::MORE_AWBS] as $count) {
                $answer = $this->accepted($this->ask('POST', '/v3/clients/generate_marketplace_awb/', ['count' => $count]));
                foreach (self::fields($answer['awb_numbers'] ?? null) as $number) {
                    $awb = self::awb($number);
                    if ($awb !== null && Db::value('SELECT 1 FROM courier_bookings WHERE awb = ? LIMIT 1', [$awb]) === null) {
                        $save(['awb' => $awb]);
                        return $awb;
                    }
                }
            }
        } finally {
            Security::unlock(self::AWB_LOCK);
        }
        throw new CourierException('Shadowfax gave no free AWB number. Please try again later.', 'temporary');
    }

    /** What the shop keeps of a booked parcel. $order is the same in the answers to booking and to tracking. */
    private function booked(mixed $order, string $awb, ?string $courierId): array
    {
        $order = self::fields($order);
        $awb = self::awb($order['awb_number'] ?? null) ?? $awb;
        return [
            'partner_order_id' => self::text($order['id'] ?? '', 40) ?: null,
            'courier_name' => self::COURIERS[$courierId ?? ''] ?? 'Shadowfax',
            'awb' => $awb,
            'tracking_url' => $this->trackingUrl($awb),
            'eta' => self::time($order['promised_delivery_date'] ?? null, 'Y-m-d'),
        ];
    }

    /** Rate and GST in paise; null for accounts without the calculator and when it fails: the parcel can be booked all the same. */
    private function price(Parcel $parcel): ?int
    {
        try {
            $answer = $this->accepted($this->ask('POST', '/v1/clients/rate_calculator/', [
                'origin_pincode' => (int) $parcel->sender['pincode'],
                'destination_pincode' => (int) $parcel->customer['pincode'],
                'service' => 'forward',
                'weight' => $parcel->weightGrams / 1000, // kilograms here, grams in the order
            ]));
        } catch (CourierException) {
            return null;
        }
        return is_numeric($answer['shipping_rate'] ?? null) ? Money::paise((float) $answer['shipping_rate']) + Money::paise((float) ($answer['gst'] ?? 0)) : null;
    }

    /** @return list<string> kinds of delivery that are open here on this part of the way */
    private function kinds(string $leg, string $pincode): array
    {
        $answer = $this->ask('GET', '/v1/clients/serviceability/?' . http_build_query(['service' => $leg, 'pincodes' => $pincode]));
        foreach (self::rows(array_is_list($answer) ? $answer : $this->accepted($answer)) as $place) {
            if (self::text($place['code'] ?? '') === $pincode) {
                return array_keys(array_intersect(self::LEGS[$leg], array_map(static fn (mixed $tier): string => strtolower(self::text($tier)), (array) ($place['services'] ?? []))));
            }
        }
        return [];
    }

    // ── Tracking ────────────────────────────────────────────

    private function tracking(array $order, string $awb): Tracking
    {
        $events = [];
        $hasLeft = false;
        foreach (self::rows($order['tracking_details'] ?? null) as $event) { // oldest first
            $code = self::text($event['status_id'] ?? '', 40);
            $state = self::state($code, $hasLeft);
            $hasLeft = $hasLeft || $state?->hasLeft() === true;
            $at = self::time($event['created'] ?? null, 'Y-m-d H:i:s');
            if ($at !== null) {
                $words = array_unique(array_filter([self::text($event['status'] ?? ''), self::text($event['remarks'] ?? '')], 'strlen'));
                $events[] = [
                    'code' => $code,
                    'text' => self::withoutPhones(self::text(implode(': ', $words)) ?: $code),
                    'location' => self::withoutPhones(self::text($event['location'] ?? '', 120)),
                    'at' => $at,
                    'state' => $state,
                ];
            }
        }
        $code = self::text($order['status'] ?? '', 40);
        $state = self::state($code, $hasLeft);
        $last = end($events);
        $text = $last !== false && $last['code'] === $code ? $last['text'] : self::withoutPhones(self::text($order['status_display'] ?? '') ?: $code);
        $isFailedPickup = in_array($code, self::ATTEMPTS, true) && !$hasLeft;
        $warning = $isFailedPickup ? "The pickup failed: $text. Keep the parcel ready." : self::WARNINGS[$code] ?? null;
        if ($state === null && $warning === null && !in_array($code, self::QUIET, true)) {
            Logger::warning('Shadowfax sent an unknown status', ['code' => $code]);
        }
        return new Tracking($state, $code, $text, $warning, self::time($order['promised_delivery_date'] ?? null, 'Y-m-d'), $this->trackingUrl($awb), $events);
    }

    /** @param bool $hasLeft the courier has collected the parcel before this */
    private static function state(string $code, bool $hasLeft): ?State
    {
        return match ($code) {
            'new', 'assigned_for_pickup', 'assigned_for_seller_pickup', 'ofp' => State::Booked,
            'picked', 'received_from_client_warehouse' => State::PickedUp,
            'recd_at_rev_hub', 'sent_to_fwd', 'recd_at_fwd_hub', 'recd_at_fwd_dc', 'assigned_for_delivery', 'reopen_ndr' => State::InTransit,
            'ofd', 'arrived_customer_doorstep' => State::OutForDelivery,
            'delivered' => State::Delivered,
            'cid', 'nc', 'na', 'on_hold' => $hasLeft ? State::Failed : null,
            'rts', 'rts_in_process', 'rts_nd', 'rto', 'rto_nd' => State::ComingBack,
            'rts_d', 'rto_d' => State::Returned,
            'cancelled_by_customer' => $hasLeft ? State::ComingBack : State::Cancelled,
            'lost' => State::Lost,
            default => null,
        };
    }

    // ── Requests and answers ────────────────────────────────

    /**
     * The answer, whatever it says: a "no" comes with HTTP 200 as well, so accepted() has to look at it.
     *
     * @throws CourierException when the token or the account is refused and when there is no usable answer
     */
    private function ask(string $method, string $path, ?array $body = null, bool $isBooking = false): array
    {
        try {
            ['status' => $status, 'json' => $json] = Http::request($method, $this->api() . $path, $body, ['Authorization' => "Token $this->token"], $isBooking ? self::BOOKING_TIMEOUT : self::TIMEOUT);
        } catch (RuntimeException) {
            [$status, $json] = [0, null];
        }
        // After a booking only a clear no counts, or a yes with an AWB.
        $isUsable = is_array($json) && (!$isBooking || $status >= 400 || ($json['message'] ?? null) === 'Failure' || self::awb($json['data']['awb_number'] ?? null) !== null);
        return match (true) {
            $status === 401 => throw new CourierException('Shadowfax does not accept this token. The testing token works only in test mode, the production token only in live mode. Copy the right one again from Shadowfax 360.', 'account'),
            $status === 403 => throw new CourierException('Shadowfax does not allow this for your account: ' . $this->words((array) $json), 'account'),
            $status === 429 => throw new CourierException('Shadowfax asked us to slow down. Please try again in a minute.', 'temporary', retryAfter: 60),
            $status >= 500, !$isUsable => throw self::noAnswer("$method $path", $status, $isBooking),
            default => $json,
        };
    }

    private static function noAnswer(string $call, int $status, bool $isBooking): CourierException
    {
        Logger::warning('Shadowfax gave no usable answer', ['call' => $call, 'status' => $status]);
        return new CourierException($isBooking
            ? 'Shadowfax gave no clear answer. The parcel may be booked all the same: the shop asks again by itself.'
            : 'Shadowfax did not answer. Please try again in a moment.', 'temporary', $isBooking);
    }

    /** @throws CourierException when Shadowfax said no */
    private function accepted(array $answer): array
    {
        if (($answer['message'] ?? null) === 'Success' || ($answer['responseCode'] ?? null) === 200) {
            return $answer;
        }
        $words = $this->words($answer);
        throw match (true) {
            stripos($words, 'wallet') !== false => new CourierException('The balance in your Shadowfax wallet is too low. Add money in Shadowfax 360 under Finance > Wallet, then book again.', 'account'),
            preg_match('/not (activated|registered)|KYC/i', $words) === 1 => new CourierException("Shadowfax does not allow this for your account: $words", 'account'),
            default => new CourierException("Shadowfax refused this: $words", 'refused'),
        };
    }

    /** Their explanation. It is a text, a list, or an object with the names of the fields, and has another name in every answer. */
    private function words(array $answer): string
    {
        $reasons = self::reasons($answer['errors'] ?? $answer['error'] ?? $answer['responseMsg'] ?? $answer['message'] ?? 'no reason given');
        return mb_substr(str_replace($this->token, '…', implode('. ', $reasons)), 0, 220);
    }

    /** @return list<string> "pincode: Invalid Pincode 12345" */
    private static function reasons(mixed $error, string $field = ''): array
    {
        if (!is_array($error)) {
            return [($field === '' ? '' : "$field: ") . self::text($error)];
        }
        $reasons = [];
        foreach ($error as $key => $part) {
            array_push($reasons, ...self::reasons($part, is_string($key) ? $key : $field));
        }
        return $reasons;
    }

    private function api(): string
    {
        return Config::str('shadowfax.api') ?: self::HOSTS[$this->isTest() ? 'test' : 'live'];
    }

    // ── Reading fields nobody has promised ──────────────────

    private static function fields(mixed $value): array
    {
        return is_array($value) ? $value : [];
    }

    /** @return list<array> */
    private static function rows(mixed $value): array
    {
        return array_values(array_filter(self::fields($value), is_array(...)));
    }

    private static function text(mixed $value, int $max = 300): string
    {
        return is_scalar($value) ? mb_substr(trim(preg_replace('/[\s\p{Cc}]+/u', ' ', strip_tags((string) $value))), 0, $max) : '';
    }

    private static function awb(mixed $value): ?string
    {
        return (is_string($value) || is_int($value)) && preg_match('/^[a-zA-Z0-9]{1,25}$/D', (string) $value) === 1 ? (string) $value : null;
    }

    /** Riders leave their numbers in remarks. Dates have as many digits, but stay. */
    private static function withoutPhones(string $text): string
    {
        return trim(preg_replace('/(?<!\d)(?!(?:\d{4}-\d\d-\d\d|\d\d-\d\d-\d{4})\b)\+?\d(?:[\s-]?\d){9,}/', '…', $text));
    }

    /** Their times end in Z or in +05:30; one without a zone is Indian. */
    private static function time(mixed $value, string $format): ?string
    {
        $time = is_string($value) ? strtotime($value) : false;
        return $time === false ? null : date($format, $time);
    }
}
