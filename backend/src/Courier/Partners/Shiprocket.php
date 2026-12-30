<?php
declare(strict_types=1);

namespace Gimt\Courier\Partners;

use Closure;
use Gimt\Courier\CourierException;
use Gimt\Courier\Parcel;
use Gimt\Courier\Partner;
use Gimt\Support\Money;
use RuntimeException;

/** Shiprocket: many couriers through one account. There an order gets a courier with the AWB, which costs money, and then a pickup. */
final class Shiprocket implements Partner
{
    /** What the API user must be allowed to do, each with a request that changes nothing. */
    private const MODULES = [
        'Orders' => '/orders?per_page=1',
        'Shipments' => '/shipments?per_page=1',
        'Courier' => '/courier/track/awb/' . self::DUMMY_AWB,
        'Settings' => self::PICKUPS,
    ];
    /** AWB of the message that tests the webhook. */
    private const DUMMY_AWB = '123456';
    private const PICKUPS = '/settings/company/pickup?isActive=1';
    /** Both lines of the address together. */
    private const MAX_ADDRESS = 190;
    private const MAX_CITY = 30;
    /** Seconds that Shiprocket gets to finish an AWB. */
    private const PAUSE = 2;
    private const TYPOGRAPHY = ['’' => "'", '‘' => "'", '“' => '"', '”' => '"', '–' => '-', '—' => '-', '…' => '...'];

    private readonly ShiprocketApi $api;

    /**
     * @param array{email: string, pickup_id: string, pickup_name: string, pickup_pincode: string, mode: string} $config
     * @param array{secret: string, webhook_token: string} $secrets
     */
    public function __construct(private readonly array $config, #[\SensitiveParameter] array $secrets)
    {
        $this->api = new ShiprocketApi($config['email'], $secrets['secret']);
    }

    public function check(): array
    {
        try {
            $balance = $this->api->read('/account/details/wallet-balance')['data']['balance_amount'] ?? null;
            $missing = array_keys(array_filter(self::MODULES, fn (string $path): bool => $this->api->send('GET', $path)['status'] === 403));
        } catch (RuntimeException $e) { // also without APP_KEY
            return ['ok' => false, 'message' => $e->getMessage()];
        }
        if ($missing !== []) {
            return ['ok' => false, 'message' => 'Shiprocket accepts this login, but the API user may not use ' . implode(', ', $missing) . '. Tick these modules in the Shiprocket panel.'];
        }
        $wallet = is_numeric($balance) ? Money::paise((float) $balance) : null;
        return ['ok' => true, 'message' => 'Shiprocket accepts this login.' . match (true) {
            $wallet === null => '',
            $wallet > 0 => ' The wallet holds ' . Money::format($wallet) . '.',
            default => ' The wallet is empty (' . Money::format($wallet) . '): recharge it before you book a parcel.',
        }];
    }

    public function pickups(): array
    {
        $pickups = [];
        foreach ((array) ($this->api->read(self::PICKUPS)['data']['shipping_address'] ?? []) as $place) {
            // Orders name the place by its nickname, not by its number.
            $nickname = ShiprocketApi::text($place['pickup_location'] ?? null, 100);
            if ($nickname !== '') {
                $lines = array_map(static fn (string $key): string => ShiprocketApi::text($place[$key] ?? null, 200), ['address', 'address_2', 'city']);
                $pickups[] = [
                    'id' => $nickname,
                    'name' => $nickname,
                    'address' => implode(', ', array_filter($lines, 'strlen')) . (($place['phone_verified'] ?? null) === 0 ? ' (phone not confirmed at Shiprocket)' : ''),
                    'pincode' => ShiprocketApi::text($place['pin_code'] ?? null, 6),
                    'is_default' => (int) ($place['is_primary_location'] ?? 0) === 1,
                ];
            }
        }
        return $pickups;
    }

    public function rates(Parcel $parcel): array
    {
        $data = $this->api->read('/courier/serviceability/?' . http_build_query([
            'pickup_postcode' => $this->config['pickup_pincode'],
            'delivery_postcode' => $parcel->customer['pincode'],
            'weight' => $parcel->weightGrams / 1000,
            'cod' => (int) $parcel->isCod(),
            'declared_value' => Money::decimal($parcel->value),
            'length' => $parcel->lengthCm,
            'breadth' => $parcel->breadthCm,
            'height' => $parcel->heightCm,
        ]))['data'] ?? [];
        $rates = [];
        foreach ((array) ($data['available_courier_companies'] ?? []) as $courier) {
            $id = self::number($courier['courier_company_id'] ?? null);
            if ($id === null || !is_numeric($courier['rate'] ?? null)) { // "N/A"
                continue;
            }
            $isRecommended = $id === self::number($data['shiprocket_recommended_courier_id'] ?? null);
            $back = $courier['rto_charges'] ?? null;
            $rates[] = [
                'courier_id' => $id,
                'courier_name' => ShiprocketApi::text($courier['courier_name'] ?? null, 80) ?: "Courier $id",
                'price' => Money::paise((float) $courier['rate']),
                'days' => is_numeric($courier['estimated_delivery_days'] ?? null) ? (int) $courier['estimated_delivery_days'] : null,
                'note' => implode(' · ', array_filter([
                    $isRecommended ? 'Recommended by Shiprocket' : null,
                    is_numeric($back) && $back > 0 ? Money::format(Money::paise((float) $back)) . ' more if it comes back' : null,
                ])) ?: null,
            ];
        }
        usort($rates, static fn (array $a, array $b): int => [$a['price'], $a['days'] ?? 99] <=> [$b['price'], $b['days'] ?? 99]);
        return $rates;
    }

    public function book(Parcel $parcel, ?string $courierId, Closure $save): void
    {
        $answer = $this->api->send('POST', '/orders/create/adhoc', $this->order($parcel), ShiprocketApi::WRITING, isBooking: true);
        $created = $answer['json'] ?? [];
        $order = self::number($created['order_id'] ?? null);
        if ($order === null) {
            // A list of the saved addresses means that the nickname is not among them.
            throw is_array($created['data'] ?? null)
                ? new CourierException("Shiprocket has no active pickup address \"{$this->config['pickup_id']}\". Choose the pickup address again under Shipping partners.", 'account')
                : $this->api->problem($answer, isBooking: true);
        }
        // Even in an answer with code 400 the order is there: only the choice of a courier by the account itself has failed.
        $shipment = self::number($created['shipment_id'] ?? null);
        $save(['partner_order_id' => $order, 'partner_shipment_id' => $shipment]);
        try {
            // An account can choose the courier by itself, then the AWB is already there and paid.
            $booked = self::booked($created);
            if ($booked === null) {
                $this->checkCash($order, $parcel);
                $booked = $this->assign($shipment, $courierId);
            }
        } catch (CourierException $e) {
            throw $e->isUnclear ? $e : $this->withdraw($order, $e);
        }
        $isOther = $courierId !== null && isset($booked['courier_id']) && $booked['courier_id'] !== $courierId;
        $save($booked + ($isOther ? ['charge' => null] : []));
    }

    public function recover(array $booking, Closure $save): bool
    {
        if ($booking['partner_shipment_id'] === null) {
            $found = $this->find($booking['reference']);
            if ($found === null) {
                return false;
            }
            $save($found);
            $booking = $found + $booking;
        }
        $shipment = $booking['partner_shipment_id'];
        $booked = $shipment === null ? null : self::booked($this->shipment($shipment));
        if ($booked !== null) {
            $save($booked);
            return true;
        }
        // Without the order nobody can give it an AWB later, so now it is certain.
        $this->cancelOrder($booking['partner_order_id']);
        return false;
    }

    public function requestPickup(array $booking, ?string $date, Closure $save): ?string
    {
        $ask = fn (array $more = []): array => $this->api->send('POST', '/courier/generate/pickup', [
            'shipment_id' => [(int) $booking['partner_shipment_id']],
        ] + ($date === null ? [] : ['pickup_date' => [$date]]) + $more, ShiprocketApi::WRITING);
        $answer = $ask();
        if (str_contains($this->api->words($answer), 'Already in Pickup Queue')) {
            // Shiprocket says the same after a pickup that went wrong, and then nobody comes.
            $status = ShiprocketTracking::code($this->shipment($booking['partner_shipment_id'])['status'] ?? null);
            if (!in_array($status, ShiprocketTracking::PICKUP_FAILED, true)) {
                return null;
            }
            $answer = $ask(['status' => 'retry']);
        }
        $words = $this->api->words($answer);
        if (str_contains($words, 'Duplicate request')) {
            return null; // booked before
        }
        $json = $answer['json'] ?? [];
        $isLater = isset($json['Booked_date']) && ($json['Status'] ?? true);
        if ($answer['status'] === 200 && (($json['pickup_status'] ?? null) == 1 || $isLater)) {
            $at = ShiprocketTracking::time($isLater ? $json['Booked_date'] : $json['response']['pickup_scheduled_date'] ?? null) ?? ($date === null ? null : "$date 00:00:00");
            if ($at !== null) {
                $save(['pickup_at' => $at]);
            }
            return null;
        }
        if ($answer['status'] === 200 && str_contains($words, 'in progress')) {
            return 'Shiprocket is booking the pickup again. Look at the state in some minutes.';
        }
        throw $this->api->problem($answer);
    }

    public function labelUrl(array $booking): ?string
    {
        $answer = $this->api->send('POST', '/courier/generate/label', ['shipment_id' => [(int) $booking['partner_shipment_id']]], ShiprocketApi::WRITING);
        $json = $answer['json'] ?? [];
        $url = $json['label_url'] ?? null;
        if (($json['label_created'] ?? null) == 1 && is_string($url) && str_starts_with($url, 'https://')) {
            return $url;
        }
        $words = $this->api->words($answer);
        throw match (true) {
            stripos($words, 'schedule pickup') !== false => new CourierException('This courier gives the label only after the pickup is booked. Ask for the pickup, then get the label.', 'refused'),
            isset($json['pusher_id']), preg_match('/try again|in queue/i', $words) === 1 => new CourierException('Shiprocket is still making the label. Please try again in 5 minutes.', 'temporary', retryAfter: 300),
            default => $this->api->problem($answer),
        };
    }

    public function isLabelHost(string $host): bool
    {
        return preg_match('/(^|\.)(s3\.ap-south-1\.amazonaws\.com|shiprocket\.(in|co))$/Di', $host) === 1;
    }

    public function cancel(array $booking): array
    {
        $words = $this->cancelOrder($booking['partner_order_id']);
        if (str_contains($words, 'RTO')) {
            return ['is_done' => false, 'note' => 'The courier already has the parcel. It is not cancelled, but comes back to you.'];
        }
        try {
            $status = ShiprocketTracking::code($this->shipment($booking['partner_shipment_id'])['status'] ?? null);
        } catch (CourierException) {
            $status = ''; // tracking tells it later
        }
        return $status === ShiprocketTracking::CANCELLED
            ? ['is_done' => true, 'note' => null]
            : ['is_done' => false, 'note' => 'Shiprocket has asked the courier to cancel. Do not hand over the parcel.'];
    }

    public function track(array $awbs): array
    {
        $answer = $this->api->send('POST', '/courier/track/awbs', ['awbs' => $awbs]);
        if ($answer['status'] !== 200 || $answer['json'] === null || isset($answer['json']['message'])) {
            throw $this->api->problem($answer);
        }
        $found = [];
        foreach ($awbs as $awb) {
            $data = $answer['json'][$awb]['tracking_data'] ?? null;
            if (is_array($data)) {
                $found[$awb] = ShiprocketTracking::read($awb, $data);
            }
        }
        return $found;
    }

    public function awbOf(array $payload): ?string
    {
        $awb = self::awb($payload['awb'] ?? null);
        return $awb === self::DUMMY_AWB ? null : $awb;
    }

    public function trackingUrl(string $awb): ?string
    {
        return self::trackingPage($awb);
    }

    /** Built here because the address in Shiprocket's answers has two slashes and does not open. */
    public static function trackingPage(string $awb): string
    {
        return 'https://shiprocket.co/tracking/' . rawurlencode($awb);
    }

    public function isTest(): bool
    {
        return false;
    }

    /**
     * Body of a new order.
     *
     * @throws CourierException when Shiprocket could not take it
     */
    private function order(Parcel $parcel): array
    {
        $customer = $parcel->customer;
        // Other signs than these are not allowed in a name.
        $name = ShiprocketApi::text(preg_replace("/[^A-Za-z .'-]+/", ' ', self::english($customer['name'], 'name')), 200);
        $line1 = self::english($customer['line1'], 'address');
        $line2 = self::english($customer['line2'], 'address');
        $city = self::english($customer['city'], 'city');
        $length = strlen(trim("$line1 $line2"));
        match (true) {
            $name === '' => self::refuse('The name of the customer has no letters.'),
            $length < 3 => self::refuse('The address is too short.'),
            $length > self::MAX_ADDRESS => self::refuse("The address has $length characters, Shiprocket takes " . self::MAX_ADDRESS . ' at most.'),
            strlen($city) > self::MAX_CITY => self::refuse('The name of the city has ' . strlen($city) . ' characters, Shiprocket takes ' . self::MAX_CITY . ' at most.'),
            !preg_match('/^(?!(\d)\1{9}$)\d{10}$/D', $customer['phone']) => self::refuse('Shiprocket needs a real phone number with 10 digits.'),
            default => null,
        };
        return [
            'order_id' => $parcel->reference,
            'order_date' => substr($parcel->orderedAt, 0, 16),
            'pickup_location' => $this->config['pickup_id'],
            'payment_method' => $parcel->isCod() ? 'COD' : 'Prepaid',
            // For cash everything the courier collects. The fields for charges stay out, or they would be added to it.
            'sub_total' => Money::rupees($parcel->isCod() ? $parcel->codAmount : $parcel->value),
            'billing_customer_name' => $name,
            'billing_last_name' => '',
            'billing_address' => $line1,
            'billing_address_2' => $line2,
            'billing_city' => $city,
            'billing_state' => self::english($customer['state'], 'state'),
            'billing_country' => 'India',
            'billing_pincode' => $customer['pincode'],
            'billing_email' => $customer['email'],
            'billing_phone' => $customer['phone'],
            'shipping_is_billing' => true,
            'shipping_email' => $customer['email'],
            'order_items' => self::items($parcel->items),
            'length' => $parcel->lengthCm,
            'breadth' => $parcel->breadthCm,
            'height' => $parcel->heightCm,
            'weight' => $parcel->weightGrams / 1000,
            'verbose' => true,
        ];
    }

    /** One SKU may appear only once. */
    private static function items(array $items): array
    {
        $lines = [];
        foreach ($items as $n => $item) {
            $sku = mb_substr($item['sku'], -50) ?: 'ITEM-' . ($n + 1);
            $lines[$sku]['item'] ??= $item;
            $lines[$sku]['units'] = ($lines[$sku]['units'] ?? 0) + $item['qty'];
            $lines[$sku]['total'] = ($lines[$sku]['total'] ?? 0) + $item['qty'] * $item['price'];
        }
        $rows = [];
        foreach ($lines as $sku => ['item' => $item, 'units' => $units, 'total' => $total]) {
            // Of a Hindi title only the English part can be sent.
            $name = ShiprocketApi::text(preg_replace('/[^\x20-\x7E]+/', ' ', strtr($item['name'], self::TYPOGRAPHY)), 200);
            $rows[] = [
                'name' => preg_match('/[A-Za-z]{2}/', $name) ? $name : (string) $sku,
                'sku' => (string) $sku,
                'units' => $units,
                'selling_price' => Money::rupees(intdiv($total, $units)),
                'tax' => $item['tax_rate'],
            ] + (preg_match('/^\d{1,15}$/D', $item['hsn'] ?? '') ? ['hsn' => $item['hsn']] : []);
        }
        return $rows;
    }

    /** One line in English letters, the only ones Shiprocket takes in names and addresses. */
    private static function english(string $text, string $what): string
    {
        $line = ShiprocketApi::text(strtr($text, self::TYPOGRAPHY), 1000);
        return preg_match('/[^\x20-\x7E]/', $line) ? self::refuse("The $what of the customer has letters that are not English. Shiprocket takes only English ones.") : $line;
    }

    private static function refuse(string $why): never
    {
        throw new CourierException("$why Book this parcel with another partner or by hand.", 'refused');
    }

    /**
     * The courier collects what Shiprocket reckons for the order. Nothing is paid yet, so a wrong amount can still be stopped.
     *
     * @throws CourierException
     */
    private function checkCash(string $order, Parcel $parcel): void
    {
        $total = $parcel->isCod() ? $this->api->read("/orders/show/$order")['data']['total'] ?? null : null;
        if (is_numeric($total) && Money::paise((float) $total) !== $parcel->codAmount) {
            throw new CourierException('The customer has to pay ' . Money::format($parcel->codAmount) . ', but Shiprocket would collect ' . Money::format(Money::paise((float) $total)) . '. Book this parcel with another partner or by hand.', 'refused');
        }
    }

    /**
     * Asks for a courier with an AWB. This costs money.
     *
     * @return array<string, ?string> columns for $save
     * @throws CourierException
     */
    private function assign(?string $shipment, ?string $courierId): array
    {
        if ($shipment === null) {
            throw new CourierException('Shiprocket took the order, but made no shipment for it.', 'refused');
        }
        $answer = $this->api->send('POST', '/courier/assign/awb', ['shipment_id' => (int) $shipment, 'is_return' => 0] + ($courierId === null ? [] : ['courier_id' => (int) $courierId]), ShiprocketApi::WRITING, isBooking: true);
        $json = $answer['json'] ?? [];
        $isGood = ($json['awb_assign_status'] ?? $json['success'] ?? false) == true;
        $booked = $isGood && is_array($json['response']['data'] ?? null) ? self::booked($json['response']['data']) : null;
        if ($booked !== null) {
            return $booked;
        }
        $problem = $this->api->problem($answer, isBooking: true);
        if (!$isGood && !$problem->isUnclear && !str_contains($this->api->words($answer), 'already assigned')) {
            throw $problem;
        }
        // Still at work, broken, or "already assigned", which is not always true: only the shipment tells. Never assign again.
        if ($answer['status'] === 200) {
            sleep(self::PAUSE); // "We are processing your request"
        }
        try {
            $booked = self::booked($this->shipment($shipment));
        } catch (CourierException) {
            // stays unclear
        }
        return $booked ?? throw ShiprocketApi::noAnswer('Shiprocket has not said yet which number the parcel gets.', isBooking: true);
    }

    /** Takes an order without AWB back, so that nobody sends it from the Shiprocket panel. */
    private function withdraw(string $order, CourierException $reason): CourierException
    {
        try {
            $this->cancelOrder($order);
            return $reason;
        } catch (CourierException) {
            return new CourierException(mb_substr($reason->getMessage(), 0, 220) . " Please cancel order $order in the Shiprocket panel.", $reason->kind, retryAfter: $reason->retryAfter);
        }
    }

    /**
     * @return string what Shiprocket says about it
     * @throws CourierException
     */
    private function cancelOrder(string $order): string
    {
        // Never with other fields: "tab_type" would cancel every new order of the account.
        $answer = $this->api->send('POST', '/orders/cancel', ['ids' => [(int) $order]], ShiprocketApi::WRITING);
        $isDone = in_array($answer['status'], [200, 204], true) && (int) ($answer['json']['status_code'] ?? 200) < 400;
        return $isDone ? $this->api->words($answer) : throw $this->api->problem($answer);
    }

    /**
     * The order with our own number.
     *
     * @return ?array{partner_order_id: string, partner_shipment_id: ?string}
     * @throws CourierException
     */
    private function find(string $reference): ?array
    {
        $orders = $this->api->read('/orders?' . http_build_query(['search' => $reference]))['data'] ?? null;
        $order = array_find((array) $orders, static fn (mixed $order): bool => ($order['channel_order_id'] ?? null) === $reference);
        $id = self::number($order['id'] ?? null);
        if (!is_array($orders) || ($order !== null && $id === null)) {
            throw ShiprocketApi::noAnswer('Shiprocket gave an answer that the shop cannot read.', isBooking: false);
        }
        return $id === null ? null : ['partner_order_id' => $id, 'partner_shipment_id' => self::number($order['shipments'][0]['id'] ?? null)];
    }

    /** The shipment with the names that the answers to "create" and "assign" use; [] when Shiprocket does not know it. */
    private function shipment(string $id): array
    {
        $data = $this->api->read("/shipments/$id")['data'] ?? [];
        return ['awb_code' => $data['awb'] ?? null, 'courier_name' => $data['courier'] ?? null, 'status' => $data['status'] ?? null];
    }

    /** Columns of a parcel that has an AWB, otherwise null. What the answer does not tell is left out. */
    private static function booked(array $data): ?array
    {
        $awb = self::awb($data['awb_code'] ?? null);
        return $awb === null ? null : array_filter([
            'awb' => $awb,
            'tracking_url' => self::trackingPage($awb),
            'courier_id' => self::number($data['courier_company_id'] ?? null),
            'courier_name' => ShiprocketApi::text($data['courier_name'] ?? null, 80) ?: null,
            'pickup_at' => ShiprocketTracking::time($data['pickup_scheduled_date'] ?? null), // some couriers book the pickup by themselves
        ]);
    }

    private static function awb(mixed $value): ?string
    {
        return (is_string($value) || is_int($value)) && preg_match('/^[\x21-\x7E]{1,40}$/D', (string) $value) ? (string) $value : null;
    }

    /** An id of Shiprocket as text. */
    private static function number(mixed $value): ?string
    {
        return (is_string($value) || is_int($value)) && preg_match('/^[1-9]\d{0,18}$/D', (string) $value) ? (string) $value : null;
    }
}
