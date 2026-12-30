<?php
declare(strict_types=1);

namespace Gimt\Courier;

use Gimt\Core\Db;
use Gimt\Support\Money;
use Gimt\Support\Settings;

/** From an order to the parcel a partner gets: may it be sent, what is in it, and what does the courier collect? */
final class OrderParcel
{
    public const MAX_GRAMS = 50_000;
    /** From this value on the law asks for an e-way bill, which the shop does not make. In paise. */
    private const EWAY_BILL = 5_000_000;
    /** Both lines together at the partner that takes the fewest. */
    private const MAX_ADDRESS = 190;

    /** Why this order cannot be booked, in one sentence; null = it can. */
    public static function problem(array $order, bool $isTestPartner): ?string
    {
        $isAddressed = array_filter(['ship_line1', 'ship_city', 'ship_state', 'ship_pincode'], static fn (string $field): bool => trim((string) $order[$field]) === '') === [];
        return match (true) {
            !$order['has_physical'] => 'Nothing in this order has to be sent.',
            $order['status'] === 'placed' => 'Mark this order as processing first.',
            !in_array($order['status'], ['processing', 'packed'], true) => 'A courier can be booked while an order is processing or packed. This one is ' . str_replace('_', ' ', $order['status']) . '.',
            (bool) $order['is_demo'] => 'This is a sample order. No courier comes for it.',
            $order['is_test'] && !$isTestPartner => 'This order was paid with test money, so no real courier is booked for it.',
            $order['payment_status'] === 'refunded' => 'The money for this order has gone back to the customer.',
            !$isAddressed || preg_match('/^[1-9]\d{5}$/', (string) $order['ship_pincode']) !== 1 => 'The delivery address is not complete.',
            Partners::mobile($order['contact_phone']) === '' => 'Couriers in India need a 10-digit Indian mobile number. This customer has another one.',
            self::value(self::items($order['id'])) >= self::EWAY_BILL => 'Goods worth ' . Money::format(self::EWAY_BILL) . ' or more need an e-way bill. Please book this parcel in the panel of the partner.',
            default => null,
        };
    }

    /** CourierDesk.parcel in admin.ts: what the form starts with. */
    public static function suggested(array $order): array
    {
        $items = self::items($order['id']);
        $defaults = Settings::get('parcel');
        $grams = $defaults['packaging_grams'];
        foreach ($items as $item) {
            $grams += $item['qty'] * ($item['weight_grams'] ?: $defaults['item_grams']);
        }
        return [
            'weight_grams' => max(1, min(self::MAX_GRAMS, $grams)),
            'length_cm' => $defaults['length_cm'],
            'breadth_cm' => $defaults['breadth_cm'],
            'height_cm' => $defaults['height_cm'],
            'cod_amount' => Money::rupees(self::codAmount($order)),
            'value' => Money::rupees(self::value($items)),
            'items_without_weight' => count(array_filter($items, static fn (array $item): bool => !$item['weight_grams'])),
        ];
    }

    /** @param array{weight_grams: int, length_cm: int, breadth_cm: int, height_cm: int} $size */
    public static function build(array $order, string $reference, array $size): Parcel
    {
        $items = self::items($order['id']);
        [$line1, $line2, $landmark] = array_map(static fn (string $field): string => trim((string) $order[$field]), ['ship_line1', 'ship_line2', 'ship_landmark']);
        $full = implode(', ', array_filter([$line2, $landmark], 'strlen'));
        return new Parcel(
            reference: $reference,
            orderedAt: $order['placed_at'] ?? $order['created_at'],
            codAmount: self::codAmount($order),
            value: self::value($items),
            shipping: Money::paise($order['shipping_total']) + Money::paise($order['cod_fee']),
            discount: array_sum(array_map(static fn (array $item): int => Money::paise($item['discount']), $items)),
            items: array_map(static fn (array $item): array => [
                'name' => $item['name'],
                'sku' => (string) $item['sku'],
                'hsn' => $item['hsn_code'],
                'qty' => $item['qty'],
                'price' => Money::paise($item['price']),
                'tax_rate' => (float) $item['gst_rate'],
            ], $items),
            customer: [
                'name' => $order['contact_name'],
                'phone' => Partners::mobile($order['contact_phone']),
                'email' => $order['contact_email'],
                'line1' => $line1,
                // The landmark helps, but is not worth a refused parcel.
                'line2' => mb_strlen("$line1 $full") > self::MAX_ADDRESS ? $line2 : $full,
                'city' => $order['ship_city'],
                'state' => $order['ship_state'],
                'pincode' => $order['ship_pincode'],
            ],
            sender: Partners::dispatch(),
            weightGrams: $size['weight_grams'],
            lengthCm: $size['length_cm'],
            breadthCm: $size['breadth_cm'],
            heightCm: $size['height_cm'],
        );
    }

    /** What the courier collects, in paise: everything for a cash order that nobody has paid yet. */
    private static function codAmount(array $order): int
    {
        return $order['payment_method'] === 'cod' && $order['payment_status'] === 'unpaid' ? Money::paise($order['grand_total']) : 0;
    }

    /** What the customer pays for the goods, in paise. */
    private static function value(array $items): int
    {
        return array_sum(array_map(static fn (array $item): int => Money::paise($item['line_total']), $items));
    }

    /** What has to be sent, with its present weight. */
    private static function items(int $orderId): array
    {
        return Db::all("SELECT i.*, p.weight_grams FROM order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = ? AND i.type = 'physical' ORDER BY i.id", [$orderId]);
    }
}
