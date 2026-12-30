<?php
declare(strict_types=1);

namespace Gimt\Store\Orders;

use DateTimeImmutable;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderService;
use Gimt\Support\Features;
use Gimt\Support\Format;
use Gimt\Support\Money;
use Gimt\Support\Settings;

/** Turns orders rows into the shapes of api.ts. */
final class OrderView
{
    /** The address a product has today, on oi = order_items and p = products; the one it was sold under when it is gone. */
    private const SLUG = 'COALESCE(p.slug, oi.slug) AS slug';

    /** @param list<array> $orders rows of orders. @return list<array> OrderCard[] */
    public static function cards(array $orders): array
    {
        $ids = array_column($orders, 'id');
        $items = [];
        foreach ($ids === [] ? [] : Db::all('SELECT oi.order_id, oi.name, ' . self::SLUG . ', oi.image, oi.qty FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.order_id IN (' . Db::in($ids) . ') ORDER BY oi.id', $ids) as $item) {
            $items[$item['order_id']][] = array_diff_key($item, ['order_id' => 1]);
        }
        return array_map(static fn (array $order): array => self::summary($order) + ['items' => $items[$order['id']] ?? []], $orders);
    }

    /** OrderDetail */
    public static function detail(array $order): array
    {
        $id = $order['id'];
        return self::summary($order) + [
            'invoice_number' => $order['invoice_number'],
            'items' => self::items($order),
            'contact_email' => $order['contact_email'],
            'contact_phone' => $order['contact_phone'],
            'contact_name' => $order['contact_name'],
            'address' => $order['ship_line1'] === null ? null : [
                'name' => $order['contact_name'],
                'phone' => $order['contact_phone'],
                'line1' => $order['ship_line1'],
                'line2' => $order['ship_line2'],
                'landmark' => $order['ship_landmark'],
                'city' => $order['ship_city'],
                'state' => $order['ship_state'],
                'pincode' => $order['ship_pincode'],
            ],
            'gstin' => $order['gstin'],
            'business_name' => $order['business_name'],
            'customer_note' => $order['customer_note'],
            'mrp_total' => Format::money($order['mrp_total']),
            'subtotal' => Format::money($order['subtotal']),
            'coupon_code' => $order['coupon_code'],
            'coupon_discount' => Format::money($order['coupon_discount']),
            'shipping_method' => $order['shipping_method'] === null
                ? null
                : Db::value('SELECT name FROM shipping_methods WHERE code = ?', [$order['shipping_method']]) ?? ucfirst($order['shipping_method']),
            'shipping_total' => Format::money($order['shipping_total']),
            'cod_fee' => Format::money($order['cod_fee']),
            'tax_total' => Format::money($order['tax_total']),
            'refunded_total' => Format::money($order['refunded_total']),
            'events' => self::events($id),
            'shipments' => self::shipments($id),
            'returns' => ReturnService::ofOrder($order),
            'can_cancel' => Features::on('order_cancel') && OrderService::canCancel($order),
            'can_pay' => OrderService::canPay($order),
            'pay_problem' => OrderService::payProblem($order),
            'has_digital' => (bool) $order['has_digital'],
            'placed_at' => Format::iso($order['placed_at']),
            'delivered_at' => Format::iso($order['delivered_at']),
        ];
    }

    /** TrackingResult: what anyone with the order number and contact may see. */
    public static function tracking(array $order): array
    {
        return self::summary($order) + [
            'ship_city' => $order['ship_city'],
            'items' => Db::all('SELECT name, image, qty FROM order_items WHERE order_id = ? ORDER BY id', [$order['id']]),
            // Payment and refund lines name amounts, which belong to the customer's account only.
            'events' => self::events($order['id'], "AND status NOT LIKE 'payment\_%' AND status NOT LIKE 'refund\_%' AND status NOT LIKE 'return\_%'"),
            'shipments' => self::shipments($order['id']),
        ];
    }

    /** InvoiceData */
    public static function invoice(array $order): array
    {
        if ($order['invoice_number'] === null) {
            throw ApiException::notFound('The invoice will be available once we start preparing your order.');
        }
        $seller = Settings::get('seller');
        // Without a delivery address the place of supply is the seller's own state.
        $intraState = $order['ship_state'] === null || self::sameState($order['ship_state'], $seller['state']);
        $rates = [];
        foreach (Db::all('SELECT gst_rate, line_total, tax_amount FROM order_items WHERE order_id = ? ORDER BY gst_rate', [$order['id']]) as $item) {
            $tax = Money::paise($item['tax_amount']);
            $rates[$item['gst_rate']]['tax'] = ($rates[$item['gst_rate']]['tax'] ?? 0) + $tax;
            $rates[$item['gst_rate']]['taxable'] = ($rates[$item['gst_rate']]['taxable'] ?? 0) + Money::paise($item['line_total']) - $tax;
        }
        $summary = [];
        foreach ($rates as $rate => $sums) {
            $summary[] = ['gst_rate' => (float) $rate, 'taxable' => Money::rupees($sums['taxable'])] + array_map(Money::rupees(...), Money::splitTax($sums['tax'], $intraState));
        }
        return [
            'order' => self::detail($order),
            'seller' => [
                'name' => $seller['name'],
                'address' => $seller['address'],
                'gstin' => $seller['gstin'],
                'email' => Settings::get('support_email'),
                'phone' => Settings::get('support_phone'),
                'state' => $seller['state'],
            ],
            'intra_state' => $intraState,
            'tax_summary' => $summary,
        ];
    }

    /** The fields OrderCard, OrderDetail and TrackingResult share. */
    private static function summary(array $order): array
    {
        return [
            'order_number' => $order['order_number'],
            'status' => $order['status'],
            'payment_status' => $order['payment_status'],
            'payment_method' => $order['payment_method'],
            'grand_total' => Format::money($order['grand_total']),
            'item_count' => $order['item_count'],
            'created_at' => Format::iso($order['created_at']),
        ];
    }

    /** OrderItem[] */
    private static function items(array $order): array
    {
        $rows = Db::all(
            'SELECT oi.*, ' . self::SLUG . ', p.is_returnable, c.slug AS category_slug, r.id AS review_id
             FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id LEFT JOIN categories c ON c.id = p.category_id LEFT JOIN reviews r ON r.product_id = oi.product_id AND r.user_id = ?
             WHERE oi.order_id = ? ORDER BY oi.id',
            [$order['user_id'], $order['id']],
        );
        $open = ReturnService::openQuantities($order['id']);
        return array_map(static function (array $item) use ($order, $open): array {
            $inReturn = $open[$item['id']] ?? 0;
            $canReturn = Features::on('returns') && ReturnService::problem($order, $item, $inReturn) === null;
            $received = $order['status'] === 'delivered' || ($item['type'] === 'digital' && in_array($order['payment_status'], ['paid', 'partially_refunded'], true) && $order['status'] !== 'cancelled');
            return [
                'id' => $item['id'],
                'product_id' => $item['product_id'],
                'type' => $item['type'],
                'category' => $item['category_slug'] === null ? null : ['slug' => $item['category_slug']],
                'name' => $item['name'],
                'slug' => $item['slug'],
                'sku' => $item['sku'],
                'image' => $item['image'],
                'mrp' => Format::money($item['mrp']),
                'price' => Format::money($item['price']),
                'qty' => $item['qty'],
                'discount' => Format::money($item['discount']),
                'line_total' => Format::money($item['line_total']),
                'gst_rate' => (float) $item['gst_rate'],
                'tax_amount' => Format::money($item['tax_amount']),
                'hsn_code' => $item['hsn_code'],
                'returned_qty' => $item['returned_qty'],
                'can_review' => Features::on('review_writing') && $received && $item['product_id'] !== null && $item['review_id'] === null,
                'can_return' => $canReturn,
                'returnable_qty' => $canReturn ? $item['qty'] - $item['returned_qty'] - $inReturn : 0,
            ];
        }, $rows);
    }

    /** OrderEvent[] */
    private static function events(int $orderId, string $and = ''): array
    {
        return array_map(
            static fn (array $event): array => ['created_at' => Format::iso($event['created_at'])] + $event,
            Db::all("SELECT status, message, created_at FROM order_events WHERE order_id = ? AND is_public = 1 $and ORDER BY id", [$orderId]),
        );
    }

    /** Shipment[] */
    private static function shipments(int $orderId): array
    {
        return array_map(static fn (array $row): array => [
            'eta' => Format::iso($row['eta']),
            'shipped_at' => Format::iso($row['shipped_at']),
            'delivered_at' => Format::iso($row['delivered_at']),
        ] + $row, Db::all('SELECT id, courier, tracking_number, tracking_url, status, eta, shipped_at, delivered_at FROM shipments WHERE order_id = ? ORDER BY id', [$orderId]));
    }

    /** "Jammu & Kashmir" and "jammu and kashmir" are the same place. */
    private static function sameState(string $a, string $b): bool
    {
        $plain = static fn (string $state): string => preg_replace('/[^a-z]/', '', str_replace('&', 'and', mb_strtolower($state)));
        return $plain($a) === $plain($b);
    }

    /** Last day a delivered order can be returned. */
    public static function returnDeadline(string $deliveredAt): string
    {
        return (new DateTimeImmutable($deliveredAt))->modify('+' . Settings::get('return_window_days') . ' days')->format('Y-m-d');
    }
}
