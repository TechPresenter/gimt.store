<?php
declare(strict_types=1);

namespace Gimt\Courier\Partners;

use Closure;
use Gimt\Core\Config;
use Gimt\Core\Http;
use Gimt\Core\Logger;
use Gimt\Courier\CourierException;
use Gimt\Courier\Parcel;
use Gimt\Courier\Partner;
use Gimt\Courier\Tracking;
use Gimt\Support\Money;
use RuntimeException;

/**
 * Shipway over its shipping API; the facts it relies on are in docs/INTEGRATIONS.md. It has no test system, gives the
 * label only once, and says "no" with HTTP 200 as well, so every answer is judged by its fields.
 */
final class Shipway implements Partner
{
    private const TIMEOUT = 20;
    private const BOOKING_TIMEOUT = 40;
    /** Limits of the form in Shipway's own panel: the API documents none. */
    private const LIMITS = ['name of the customer' => 100, 'first line of the address' => 300, 'second line of the address' => 300];
    /** Beside letters and digits, as a part of a regular expression. */
    private const ADDRESS_SIGNS = '.,\-\/\\\\#&\'():;+@_"*';
    private const NAME_SIGNS = '.\'&';
    private const PICKUP_TIME = '14:00';
    private const CLOSING_TIME = '18:00';
    private const PICKUP_PLACE = 'Please look at it in the Shipway panel under Orders > Pickup & Manifest.';
    /** Orders that are new, processed, manifested or dispatched. */
    private const LIVING = ['O', 'A', 'E', 'G'];
    private const MANIFESTED = 'E';

    private readonly string $key;
    private readonly string $login;

    /**
     * @param array{email: string, pickup_id: string, pickup_name: string, pickup_pincode: string, mode: string} $config
     * @param array{secret: string, webhook_token: string} $secrets
     */
    public function __construct(private readonly array $config, #[\SensitiveParameter] array $secrets)
    {
        $this->key = $secrets['secret'];
        $this->login = base64_encode("{$config['email']}:$this->key");
    }

    public function check(): array
    {
        try {
            $hasPickup = $this->pickups() !== [];
        } catch (CourierException $e) {
            return ['ok' => false, 'message' => $e->getMessage()];
        }
        return ['ok' => true, 'message' => 'Shipway accepts this licence key.' . ($hasPickup ? '' : ' It has no pickup address yet: add one in the Shipway panel under Settings > Pickup Address.')];
    }

    public function pickups(): array
    {
        $pickups = [];
        foreach ($this->entries('/getwarehouses') as $id => $place) {
            $parts = array_map(static fn (string $field): string => self::text($place[$field] ?? ''), ['address_1', 'address_2', 'city', 'state']);
            $pickups[] = [
                'id' => self::text($place['warehouse_id'] ?? $id),
                'name' => self::text($place['title'] ?? ''),
                'address' => implode(', ', array_filter($parts, 'strlen')),
                'pincode' => self::text($place['pincode'] ?? ''),
                'is_default' => self::text($place['default'] ?? '') === '1',
            ];
        }
        return $pickups;
    }

    public function rates(Parcel $parcel): array
    {
        // This list knows who delivers there, the next one what it costs. Each names couriers that are not in the other.
        $type = $parcel->isCod() ? 'C' : 'P';
        $served = [];
        foreach ($this->entries('/pincodeserviceable', ['pincode' => $parcel->customer['pincode'], 'payment_type' => $type]) as $courier) {
            if (($courier['payment_type'] ?? $type) === $type) {
                $served[] = self::text($courier['carrier_id'] ?? '');
            }
        }
        if ($served === []) {
            return [];
        }
        $answer = $this->call('GET', '/getshipwaycarrierrates?' . http_build_query([
            'fromPincode' => $this->config['pickup_pincode'],
            'toPincode' => $parcel->customer['pincode'],
            'paymentType' => $parcel->isCod() ? 'cod' : 'prepaid',
            'length' => $parcel->lengthCm,
            'breadth' => $parcel->breadthCm,
            'height' => $parcel->heightCm,
            'weight' => (string) ($parcel->weightGrams / 1000), // kilograms here, grams in the order
        ] + ($parcel->isCod() ? ['cummulativePrice' => (int) ceil($parcel->codAmount / 100)] : [])));
        if (!is_array($answer['rate_card'] ?? null) && !self::isYes($answer['success'] ?? null)) {
            throw new CourierException('Shipway named no prices for this parcel.' . self::quoted($this->words($answer)), 'temporary');
        }
        $rates = [];
        foreach (self::rows($answer['rate_card'] ?? null) as $card) {
            $id = self::text($card['carrier_id'] ?? '');
            if (in_array($id, $served, true)) {
                $back = self::paise($card['rto_charge'] ?? null);
                $rates[] = [
                    'courier_id' => $id,
                    'courier_name' => self::text($card['courier_name'] ?? '', 80),
                    'price' => self::paise($card['delivery_charge'] ?? null),
                    'days' => null,
                    'note' => 'Estimate without GST' . ($parcel->isCod() ? ' and perhaps without the cash fee' : '') . '.' . ($back === null ? '' : ' If the parcel comes back: ' . Money::format($back) . ' more.'),
                ];
            }
        }
        usort($rates, static fn (array $a, array $b): int => ($a['price'] ?? PHP_INT_MAX) <=> ($b['price'] ?? PHP_INT_MAX));
        return $rates;
    }

    public function book(Parcel $parcel, ?string $courierId, Closure $save): void
    {
        $answer = $this->call('POST', '/v2orders', $this->order($parcel, $courierId), isBooking: true);
        $isStored = self::isYes($answer['success'] ?? $answer['status'] ?? null);
        $given = $answer['awb_response'] ?? [];
        if (!is_array($given)) {
            // Some have seen a bare text here: an explanation, or the number itself.
            $given = [self::awb($given) === null ? 'error' : 'AWB' => $given];
        }
        $awb = self::awb($given['AWB'] ?? null);
        $isAssigned = self::isYes($given['success'] ?? null);
        if ($isAssigned && $awb !== null) {
            $carrierId = self::text($given['carrier_id'] ?? '', 20) ?: $courierId;
            $save(['awb' => $awb, 'courier_id' => $carrierId, 'label_url' => self::link($given['shipping_url'] ?? null, 500)]);
            if ($carrierId !== $courierId) {
                // Name and price were those of the courier the shop has asked for.
                $save($this->courier(static fn (array $courier): bool => self::text($courier['id'] ?? '') === $carrierId) + ['courier_name' => null, 'charge' => null]);
            }
            return;
        }
        $words = $this->words($isStored ? $given : $answer);
        // Half a yes, or "AWB assignment is in progress, please have patience": the lookup finds out what became of it.
        if ($isAssigned || $awb !== null || preg_match('/in progress|have patience/i', $words) === 1) {
            throw self::unclear();
        }
        $leftover = $isStored && !$this->removeOrder($parcel->reference) ? " The order $parcel->reference is still in the Shipway panel: cancel it there." : '';
        throw match (true) {
            preg_match('/insufficient.*balance|balance.*insufficient/i', $words) === 1 => new CourierException("The balance in your Shipway wallet is too low. Recharge it in the Shipway panel, then book again.$leftover", 'account'),
            stripos($words, 'already exists') !== false => new CourierException("Shipway already has a parcel with the number $parcel->reference. Look at it in the Shipway panel before you book again.", 'refused'),
            default => new CourierException("Shipway did not book this parcel.$leftover" . self::quoted($words), 'refused'),
        };
    }

    public function recover(array $booking, Closure $save): bool
    {
        $order = $this->find($booking['reference']);
        if ($order === null) {
            return false;
        }
        $awb = self::awb($order['tracking_number'] ?? null);
        if ($awb !== null) {
            $save(['awb' => $awb]);
            if ($booking['courier_id'] === null) { // Shipway has chosen, and tells only the names
                $names = static fn (array $row): array => [$row['name'] ?? null, $row['carrier_title'] ?? null];
                $save($this->courier(static fn (array $courier): bool => $names($courier) === $names($order)) ?: ['courier_name' => self::text($order['name'] ?? '', 80) ?: null]);
            }
            return true;
        }
        // Without a number it costs nothing, but Shipway may be told to assign couriers to new orders by itself.
        if (!$this->removeOrder($booking['reference']) && in_array($order['status'] ?? 'O', self::LIVING, true)) {
            throw new CourierException("Shipway has the order {$booking['reference']} but gives no AWB for it yet. Look at it in the Shipway panel if this stays so.", 'temporary', isUnclear: true);
        }
        return false;
    }

    public function requestPickup(array $booking, ?string $date, Closure $save): ?string
    {
        $courierId = (string) $booking['courier_id'];
        if ($courierId === '') {
            return 'Shipway did not say which courier has this parcel. ' . self::PICKUP_PLACE;
        }
        $manifest = '';
        // A second manifest would be made when the answer to the first one got lost.
        if (($this->find($booking['reference'])['status'] ?? null) !== self::MANIFESTED) {
            $answer = $this->call('POST', '/Createmanifest/', ['order_ids' => [$booking['reference']]]);
            if (!self::isYes($answer['status'] ?? $answer['success'] ?? null)) {
                return 'Shipway made no manifest, so no pickup was asked for. ' . self::PICKUP_PLACE . self::quoted($this->words($answer));
            }
            $manifest = self::text($answer['manifest_ids'] ?? $answer['manifest ids'] ?? '', 40);
        }
        $date ??= date('Y-m-d', time() + ((int) date('G') < 12 ? 0 : 86400));
        $answer = $this->call('POST', '/createpickup/', [
            'pickup_date' => $date,
            'pickup_time' => self::PICKUP_TIME,
            'office_close_time' => self::CLOSING_TIME,
            'package_count' => '1',
            'carrier_id' => $courierId,
            'warehouse_id' => $this->config['pickup_id'],
            'return_warehouse_id' => $this->config['pickup_id'],
            'payment_type' => (float) $booking['cod_amount'] > 0 ? 'C' : 'P',
            'order_ids' => [$booking['reference']],
        ]);
        if (!self::isYes($answer['success'] ?? null) || !empty($answer['error'])) {
            return 'Shipway did not confirm the pickup' . ($manifest === '' ? '' : " of manifest $manifest") . '. ' . self::PICKUP_PLACE . self::quoted($this->words($answer));
        }
        $save(['pickup_at' => "$date " . self::PICKUP_TIME . ':00']);
        return null;
    }

    public function labelUrl(array $booking): ?string
    {
        return $booking['label_url'];
    }

    public function isLabelHost(string $host): bool
    {
        return str_ends_with(strtolower($host), '.shipway.com');
    }

    public function cancel(array $booking): array
    {
        $answer = $this->call('POST', '/Cancel/', ['awb_number' => [$booking['awb']]]);
        if (!in_array($booking['awb'], explode(',', str_replace(' ', '', self::text($answer['shipment_success_tracking_numbers'] ?? ''))), true)) {
            // When the answer to an earlier try got lost, the order is there without this number, and Shipway refuses to cancel it again.
            $order = $this->find($booking['reference']);
            if ($order === null || self::awb($order['tracking_number'] ?? null) === $booking['awb']) {
                throw new CourierException('Shipway did not cancel this parcel.' . self::quoted($this->words($answer)), 'refused');
            }
        }
        // The order is new again now, and nobody shall book it a second time in the Shipway panel.
        $this->removeOrder($booking['reference']);
        return ['is_done' => true, 'note' => 'Do not hand this parcel over: with many couriers Shipway cancels only in its own system, so somebody may still come for it.'];
    }

    public function track(array $awbs): array
    {
        $answer = $this->call('GET', '/tracking?awb_numbers=' . implode(',', array_map(rawurlencode(...), $awbs)) . '&tracking_history=1');
        if (!array_is_list($answer)) {
            throw new CourierException('Shipway did not tell where the parcels are.' . self::quoted($this->words($answer)), 'temporary');
        }
        // AWBs of digits come back as numbers, without zeros at the front.
        $asked = array_combine(array_map(static fn (string $awb): string => ltrim($awb, '0'), $awbs), $awbs);
        $found = [];
        foreach (self::rows($answer) as $row) {
            $awb = $asked[ltrim(self::text($row['awb'] ?? ''), '0')] ?? null;
            if ($awb !== null && is_array($row['tracking_details'] ?? null)) {
                $found[$awb] = self::tracking($row['tracking_details']);
            }
        }
        return $found;
    }

    public function awbOf(array $payload): ?string
    {
        return self::awb($payload['awbno'] ?? $payload['api_input']['awbno'] ?? null);
    }

    public function trackingUrl(string $awb): ?string
    {
        return null; // the name of the shop at Shipway is part of the address, and only track() tells it
    }

    public function isTest(): bool
    {
        return false;
    }

    // ── Booking ─────────────────────────────────────────────

    /** The order as Shipway wants it: rupees as text, prices with GST inside (taxes 0), grams and centimetres. */
    private function order(Parcel $parcel, ?string $courierId): array
    {
        $customer = $parcel->customer;
        $name = self::only(self::NAME_SIGNS, $customer['name']);
        $line1 = self::only(self::ADDRESS_SIGNS, $customer['line1']);
        $line2 = self::only(self::ADDRESS_SIGNS, $customer['line2']);
        foreach (array_combine(array_keys(self::LIMITS), [$name, $line1, $line2]) as $what => $text) {
            if (mb_strlen($text) > self::LIMITS[$what]) {
                throw new CourierException("The $what is too long for Shipway: " . mb_strlen($text) . ' characters, at most ' . self::LIMITS[$what] . '. Please shorten it.', 'refused');
            }
        }
        preg_match('/^(.*?)(?: (\S+))?$/u', $name, $names);
        $order = [
            'order_id' => $parcel->reference,
            'warehouse_id' => $this->config['pickup_id'],
            'return_warehouse_id' => $this->config['pickup_id'], // some couriers accept no other address
            'products' => array_map(static fn (array $item): array => [
                'product' => self::text($item['name'], 200),
                'price' => Money::decimal($item['price']),
                'product_code' => $item['sku'],
                'hsn_code' => (string) $item['hsn'],
                'product_quantity' => (string) $item['qty'],
                'discount' => '0', // the discount of the whole order is below, and only one of the two may be used
                'tax_rate' => (string) $item['tax_rate'],
                'tax_title' => strcasecmp($customer['state'], $parcel->sender['state']) === 0 ? 'SGST' : 'IGST',
            ], $parcel->items),
            'discount' => Money::decimal($parcel->discount),
            'shipping' => Money::decimal($parcel->shipping),
            'order_total' => Money::decimal($parcel->isCod() ? $parcel->codAmount : $parcel->value + $parcel->shipping), // for cash orders this is what the courier collects
            'gift_card_amt' => '0',
            'taxes' => '0',
            'payment_type' => $parcel->isCod() ? 'C' : 'P',
            'email' => $customer['email'],
            'order_weight' => (string) $parcel->weightGrams,
            'box_length' => (string) $parcel->lengthCm,
            'box_breadth' => (string) $parcel->breadthCm,
            'box_height' => (string) $parcel->heightCm,
            'order_date' => $parcel->orderedAt,
        ] + ($courierId === null ? [] : ['carrier_id' => (int) $courierId]);
        foreach (['billing', 'shipping'] as $kind) {
            $order += [
                "{$kind}_firstname" => $names[1],
                "{$kind}_lastname" => $names[2] ?? '',
                "{$kind}_address" => $line1,
                "{$kind}_address2" => $line2,
                "{$kind}_city" => self::only('', $customer['city'], digits: ''),
                "{$kind}_state" => self::only('', $customer['state'], digits: ''),
                "{$kind}_country" => 'India',
                "{$kind}_zipcode" => $customer['pincode'],
                "{$kind}_phone" => $customer['phone'],
            ];
        }
        return $order;
    }

    /** Takes away an order that has no AWB. false = it is still there, or nobody knows. */
    private function removeOrder(string $reference): bool
    {
        try {
            $answer = $this->call('POST', '/Cancelorders/', ['order_ids' => [$reference]]);
        } catch (CourierException) {
            return false;
        }
        return self::isYes(self::rows($answer)[0]['success'] ?? null);
    }

    /** The order with exactly this number; the search of Shipway may find others too. */
    private function find(string $reference): ?array
    {
        foreach ($this->entries('/getorders', ['orderid' => $reference]) as $order) {
            if (self::text($order['order_id'] ?? '') === $reference) {
                return $order;
            }
        }
        return null;
    }

    /**
     * Number and name of the courier that Shipway has chosen itself.
     *
     * @param callable(array): bool $isIt
     * @return array{courier_id?: string, courier_name?: string} [] when Shipway does not say: the parcel is booked all the same
     */
    private function courier(callable $isIt): array
    {
        try {
            foreach ($this->entries('/getcarrier') as $courier) {
                if ($isIt($courier)) {
                    return ['courier_id' => self::text($courier['id'] ?? '', 20), 'courier_name' => self::text($courier['name'] ?? '', 80)];
                }
            }
        } catch (CourierException) {
        }
        return [];
    }

    // ── Tracking ────────────────────────────────────────────

    private static function tracking(array $details): Tracking
    {
        $events = [];
        foreach (self::rows($details['shipment_track_activities'] ?? $details['tracking_history'] ?? null) as $scan) {
            $time = strtotime(self::text($scan['date'] ?? $scan['timestamp'] ?? ''));
            $words = self::text($scan['activity'] ?? $scan['status'] ?? '');
            if ($time > 0 && $words !== '') { // 0000-00-00 is a time for PHP, too
                $events[] = [
                    'code' => '', // scans come without one
                    'text' => self::withoutPhones($words),
                    'location' => self::withoutPhones(self::text($scan['location'] ?? '', 120)),
                    'at' => date('Y-m-d H:i:s', $time),
                    'state' => ShipwayCodes::state($words),
                ];
            }
        }
        usort($events, static fn (array $a, array $b): int => $b['at'] <=> $a['at']);
        $code = self::text($details['shipment_status'] ?? '', 40);
        if (!ShipwayCodes::isKnown($code)) {
            Logger::warning('Shipway sent an unknown status', ['code' => $code]);
        }
        $url = self::link($details['track_url'] ?? null, 300);
        return new Tracking(
            ShipwayCodes::state($code),
            $code,
            $events[0]['text'] ?? self::withoutPhones(ShipwayCodes::name($code)),
            ShipwayCodes::warning($code),
            trackingUrl: $url !== null && str_ends_with((string) parse_url($url, PHP_URL_HOST), '.shipway.com') ? $url : null,
            events: $events,
        );
    }

    // ── Requests and answers ────────────────────────────────

    /**
     * The entries below "message". A text there means that nothing was found.
     *
     * @return array<array-key, array>
     * @throws CourierException
     */
    private function entries(string $path, array $query = []): array
    {
        $answer = $this->call('GET', $path . ($query === [] ? '' : '?' . http_build_query($query)));
        if (!self::isYes($answer['success'] ?? null)) {
            throw new CourierException('Shipway did not answer as expected. Please try again later.' . self::quoted($this->words($answer)), 'temporary');
        }
        return is_array($answer['message'] ?? null) ? array_filter($answer['message'], is_array(...)) : [];
    }

    /**
     * The answer, whatever it says: a "no" comes with HTTP 200 as well.
     *
     * @throws CourierException when the key or the account is refused and when there is no usable answer
     */
    private function call(string $method, string $path, ?array $body = null, bool $isBooking = false): array
    {
        try {
            $response = Http::request($method, Config::str('shipway.api') . $path, $body, ['Authorization' => "Basic $this->login"], $isBooking ? self::BOOKING_TIMEOUT : self::TIMEOUT);
        } catch (RuntimeException) {
            $response = ['status' => 0, 'body' => '', 'headers' => []];
        }
        $status = $response['status'];
        $answer = json_decode($response['body'], true, 512, JSON_BIGINT_AS_STRING); // long AWBs come as numbers
        if (is_string($answer)) {
            $answer = ['success' => false, 'message' => $answer];
        }
        // After a booking only a clear yes or no counts.
        $isUsable = is_array($answer) && (!$isBooking || isset($answer['success']) || isset($answer['status']));
        return match (true) {
            $status === 401 => throw new CourierException('Shipway does not accept this e-mail address and licence key. Copy the key again from the Shipway panel under Settings > Profile; it is not the password of the panel.', 'account'),
            $status === 403 => throw new CourierException('Shipway does not allow this for your account.' . self::quoted($this->words((array) $answer)), 'account'),
            $status === 429 => throw new CourierException('Shipway asked us to slow down. Please try again in a minute.', 'temporary', retryAfter: max(60, min((int) ($response['headers']['retry-after'] ?? 0), 3600))),
            $status >= 500, !$isUsable => throw $isBooking ? self::unclear() : new CourierException('Shipway did not answer. Please try again in a moment.', 'temporary'),
            default => $answer,
        };
    }

    private static function unclear(): CourierException
    {
        return new CourierException('Shipway gave no clear answer. The parcel may be booked all the same, so please do not book it again before the shop has asked Shipway.', 'temporary', isUnclear: true);
    }

    /** "Yes" has many forms at Shipway. */
    private static function isYes(mixed $value): bool
    {
        return in_array(is_string($value) ? strtolower(trim($value)) : $value, [true, 1, '1', 'success', 'true'], true);
    }

    /** Their explanation: a text or a list of texts in "error", which is often only a flag, else in "message". */
    private function words(array $answer): string
    {
        foreach (['error', 'message'] as $field) {
            $texts = [];
            foreach ((array) ($answer[$field] ?? []) as $text) {
                $texts[] = self::text($text);
            }
            $words = implode(' ', preg_grep('/\p{L}{2}/u', $texts));
            if ($words !== '') {
                return mb_substr(str_replace([$this->login, $this->key], '…', $words), 0, 150);
            }
        }
        return '';
    }

    /** Their words at the end of a message of ours; ours are short enough to keep both under 300 characters. */
    private static function quoted(string $words): string
    {
        return $words === '' ? '' : " Shipway says: \"$words\"";
    }

    // ── Reading fields nobody has promised ──────────────────

    /** @return list<array> */
    private static function rows(mixed $value): array
    {
        return is_array($value) ? array_values(array_filter($value, is_array(...))) : [];
    }

    private static function text(mixed $value, int $max = 300): string
    {
        return is_scalar($value) ? mb_substr(trim(preg_replace('/[\s\p{Cc}]+/u', ' ', strip_tags((string) $value))), 0, $max) : '';
    }

    private static function awb(mixed $value): ?string
    {
        return preg_match('/^(?=.*\d{3})[a-zA-Z0-9-]{5,40}$/D', self::text($value)) === 1 ? self::text($value) : null;
    }

    private static function paise(mixed $rupees): ?int
    {
        return is_numeric($rupees) ? Money::paise((float) $rupees) : null;
    }

    private static function link(mixed $url, int $max): ?string
    {
        return is_string($url) && strlen($url) <= $max && preg_match('~^https://[a-z0-9.-]+/[^\s"\'<>\\\\]*$~iD', $url) === 1 ? $url : null;
    }

    /** Riders leave their numbers in remarks. Dates have as many digits, but stay. */
    private static function withoutPhones(string $text): string
    {
        return trim(preg_replace('/(?<!\d)(?!(?:\d{4}-\d\d-\d\d|\d\d-\d\d-\d{4})\b)\+?\d(?:[\s-]?\d){9,}/', '…', $text));
    }

    /** Leaves letters, digits and these signs; Shipway's own form takes nothing else. */
    private static function only(string $signs, string $text, string $digits = '\p{N}'): string
    {
        $text = strtr($text, ['’' => "'", '‘' => "'", '“' => '"', '”' => '"', '–' => '-', '—' => '-']);
        return trim(preg_replace("/[^\\p{L}\\p{M}$digits$signs]+/u", ' ', $text));
    }
}
