<?php
declare(strict_types=1);

namespace Gimt\Messaging;

use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Format;
use Gimt\Support\Money;
use Gimt\Support\Settings;

/**
 * Every moment the shop can write about on WhatsApp: who gets it, which consent it needs, the values a template may use
 * and a text the owner can submit to Meta. Suggested texts neither start nor end with a value, because Meta refuses that.
 */
final class WhatsAppEvents
{
    /** Shop value => [name, example]. */
    public const VALUES = [
        'customer_name' => ['First name of the customer', 'Asha'],
        'order_number' => ['Order number', 'GIMT2456'],
        'order_total' => ['Order total', '₹1,299'],
        'items' => ['Products', 'Indian Polity and 2 more'],
        'city' => ['City', 'Jaipur'],
        'payment_method' => ['Way of paying', 'Cash on delivery'],
        'order_url' => ['Link to the order', 'https://gimt.store/account/orders/GIMT2456'],
        'courier' => ['Courier', 'Delhivery'],
        'tracking_number' => ['Tracking number', '1490827365520'],
        'tracking_url' => ['Tracking link', 'https://www.delhivery.com/track/package/1490827365520'],
        'eta' => ['Expected delivery', '2 Jan 2027'],
        'cancel_reason' => ['Reason', 'Ordered by mistake'],
        'refund_amount' => ['Refunded amount', '₹1,299'],
        'ebooks' => ['E-books', 'NCERT Physics Class 12'],
        'library_url' => ['Link to the digital library', 'https://gimt.store/account/library'],
        'cart_url' => ['Link to the cart', 'https://gimt.store/cart'],
        'cart_total' => ['Value of the cart', '₹1,299'],
        'quote_number' => ['Quote number', 'BQ1042'],
        'quote_amount' => ['Quoted amount', '₹84,500'],
        'quote_valid_until' => ['Quote valid until', '31 Jan 2027'],
        'quote_url' => ['Link to the quotes of the customer', 'https://gimt.store/account/quotes'],
        'institution' => ['School or institution', 'Delhi Public School'],
        'store_name' => ['Name of the store', 'GIMT.Store'],
        'support_phone' => ['Support phone number', '+91 96254 46477'],
    ];
    private const ORDER = ['customer_name', 'order_number', 'order_total', 'items', 'payment_method', 'city', 'order_url'];
    private const SHOP = ['store_name', 'support_phone'];

    /**
     * purpose: order = needs the consent for order updates, marketing = needs the marketing consent, staff = goes to the
     * staff numbers. delay = hours until a reminder; only reminders have one.
     */
    private const EVENTS = [
        'order_placed' => [
            'label' => 'Order placed', 'help' => 'Sent when an online order is paid and has something to deliver.', 'purpose' => 'order',
            'values' => self::ORDER, 'template' => 'order_placed', 'params' => ['customer_name', 'order_number', 'order_total', 'order_url'],
            'text' => "Hello {{1}}, thank you for your order {{2}} at {store}. We have received it and will pack it soon.\n\nOrder total: {{3}}\nSee your order: {{4}}\n\nWe will write again when it is on its way.",
        ],
        'payment_received' => [
            'label' => 'Payment received', 'help' => 'Sent after every successful online payment. If "Order placed" is on too, customers get both, so one of them is usually enough.', 'purpose' => 'order',
            'values' => self::ORDER, 'template' => 'payment_received', 'params' => ['customer_name', 'order_total', 'order_number', 'order_url'],
            'text' => "Hello {{1}}, we have received your payment of {{2}} for order {{3}}.\n\nYour invoice is here: {{4}}\n\nThank you for shopping with {store}.",
        ],
        'cod_order' => [
            'label' => 'Cash on delivery order', 'help' => 'Sent as soon as a cash on delivery order is placed.', 'purpose' => 'order',
            'values' => self::ORDER, 'template' => 'cod_order_confirmed', 'params' => ['customer_name', 'order_number', 'order_total', 'order_url'],
            'text' => "Hello {{1}}, your cash on delivery order {{2}} at {store} is confirmed.\n\nPlease keep {{3}} ready when it arrives.\nSee or cancel the order: {{4}}\n\nThank you for your order.",
        ],
        'order_shipped' => [
            'label' => 'Shipped', 'help' => 'Sent when you enter the courier and tracking number of an order.', 'purpose' => 'order',
            'values' => [...self::ORDER, 'courier', 'tracking_number', 'tracking_url', 'eta'], 'template' => 'order_shipped', 'params' => ['customer_name', 'order_number', 'courier', 'tracking_number', 'tracking_url'],
            'text' => "Hello {{1}}, your order {{2}} is on its way with {{3}}.\n\nTracking number: {{4}}\nFollow the parcel: {{5}}\n\nThank you for shopping with {store}.",
        ],
        'out_for_delivery' => [
            'label' => 'Out for delivery', 'help' => 'Sent when an order is marked as out for delivery.', 'purpose' => 'order',
            'values' => [...self::ORDER, 'courier', 'tracking_number', 'tracking_url'], 'template' => 'order_out_for_delivery', 'params' => ['customer_name', 'order_number', 'courier'],
            'text' => "Hello {{1}}, your order {{2}} will reach you today with {{3}}.\n\nPlease keep your phone nearby so that the courier can reach you.",
        ],
        'order_delivered' => [
            'label' => 'Delivered', 'help' => 'Sent when an order is marked as delivered.', 'purpose' => 'order',
            'values' => self::ORDER, 'template' => 'order_delivered', 'params' => ['customer_name', 'order_number', 'support_phone'],
            'text' => "Hello {{1}}, your order {{2}} has been delivered.\n\nIf anything is missing or damaged, call us at {{3}} and we will help.",
        ],
        'order_cancelled' => [
            'label' => 'Cancelled', 'help' => 'Sent when an order is cancelled by the customer or by you. Orders that were never paid in time are left out.', 'purpose' => 'order',
            'values' => [...self::ORDER, 'cancel_reason'], 'template' => 'order_cancelled', 'params' => ['customer_name', 'order_number', 'cancel_reason'],
            'text' => "Hello {{1}}, your order {{2}} has been cancelled. Reason: {{3}}\n\nIf you have already paid, we will refund the amount and tell you when it is done.",
        ],
        'refund_done' => [
            'label' => 'Refund', 'help' => 'Sent when a refund has gone through.', 'purpose' => 'order',
            'values' => [...self::ORDER, 'refund_amount'], 'template' => 'refund_done', 'params' => ['customer_name', 'refund_amount', 'order_number'],
            'text' => "Hello {{1}}, we have refunded {{2}} for your order {{3}}.\n\nDepending on your bank it takes up to 7 working days until you see the money.",
        ],
        'ebook_ready' => [
            'label' => 'E-book ready', 'help' => 'Sent when the e-books of an order can be read.', 'purpose' => 'order',
            'values' => [...self::ORDER, 'ebooks', 'library_url'], 'template' => 'ebook_ready', 'params' => ['customer_name', 'ebooks', 'library_url'],
            'text' => "Hello {{1}}, your e-book is ready: {{2}}\n\nOpen your digital library: {{3}}\n\nEnjoy reading.",
        ],
        'quote_sent' => [
            'label' => 'Quotation sent', 'help' => 'Sent together with the quotation e-mail to schools and institutions that asked for messages on WhatsApp.', 'purpose' => 'order',
            'values' => ['customer_name', 'institution', 'quote_number', 'quote_amount', 'quote_valid_until', 'quote_url'], 'template' => 'quote_sent', 'params' => ['customer_name', 'quote_number', 'quote_amount', 'quote_valid_until'],
            'text' => "Hello {{1}}, your quotation {{2}} from {store} is ready.\n\nAmount: {{3}}\nValid until: {{4}}\n\nWe have sent the details to your e-mail address.",
        ],
        'cart_abandoned' => [
            'label' => 'Forgotten cart', 'help' => 'A reminder for customers who left products in their cart. Once a week at most, and only between 9 AM and 9 PM.', 'purpose' => 'marketing', 'delay' => 3,
            'values' => ['customer_name', 'items', 'cart_total', 'cart_url'], 'template' => 'cart_reminder', 'params' => ['customer_name', 'items', 'cart_url'],
            'text' => "Hello {{1}}, you left something in your cart at {store}: {{2}}\n\nContinue here: {{3}}\n\nYou can switch these reminders off in your profile at any time.",
        ],
        'review_request' => [
            'label' => 'Ask for a review', 'help' => 'Some days after the delivery, if the customer has not reviewed the products yet. Only between 9 AM and 9 PM.', 'purpose' => 'marketing', 'delay' => 168,
            'values' => ['customer_name', 'items', 'order_number', 'order_url'], 'template' => 'review_request', 'params' => ['customer_name', 'items', 'order_url'],
            'text' => "Hello {{1}}, how do you like your order: {{2}}?\n\nYour review helps other students choose: {{3}}\n\nYou can switch these messages off in your profile at any time.",
        ],
        'staff_order' => [
            'label' => 'New order', 'help' => 'Tells your team about every confirmed order.', 'purpose' => 'staff',
            'values' => self::ORDER, 'template' => 'staff_new_order', 'params' => ['order_number', 'order_total', 'payment_method', 'city'],
            'text' => "New order {{1}} for {{2}}, {{3}}.\nDelivery to: {{4}}\n\nOpen the admin panel to pack it.",
        ],
        'staff_cancelled' => [
            'label' => 'Order cancelled', 'help' => 'Tells your team that a confirmed order was cancelled, so that nobody packs it.', 'purpose' => 'staff',
            'values' => [...self::ORDER, 'cancel_reason'], 'template' => 'staff_order_cancelled', 'params' => ['order_number', 'order_total', 'cancel_reason'],
            'text' => "Order {{1}} for {{2}} was cancelled. Reason: {{3}}\n\nPlease do not pack it.",
        ],
        'staff_quote' => [
            'label' => 'New quotation request', 'help' => 'Tells your team about a request from a school or institution.', 'purpose' => 'staff',
            'values' => ['quote_number', 'institution', 'customer_name', 'city'], 'template' => 'staff_quote_request', 'params' => ['quote_number', 'institution', 'city'],
            'text' => "New quotation request {{1}} from {{2}}, {{3}}.\n\nOpen the admin panel to answer it.",
        ],
    ];

    /** @return array<string, array> */
    public static function all(): array
    {
        return array_map(static fn (array $event): array => ['values' => [...$event['values'], ...self::SHOP]] + $event + ['delay' => null], self::EVENTS);
    }

    public static function find(string $event): ?array
    {
        return self::all()[$event] ?? null;
    }

    /** The suggested template text with the name of this store. */
    public static function suggestion(array $event): string
    {
        return str_replace('{store}', Settings::get('store_name'), $event['text']);
    }

    /**
     * The value of everything the context knows about.
     *
     * @param array{order?: array, items?: array, shipment?: array, refund?: array, titles?: array, quote?: array, cart?: array} $context database rows
     * @return array<string, string>
     */
    public static function values(array $context): array
    {
        $values = ['store_name' => Settings::get('store_name'), 'support_phone' => Settings::get('support_phone')];
        if (isset($context['order'])) {
            $values += self::order($context['order'], $context['items'] ?? null);
            $values += self::shipment($context['shipment'] ?? Db::one('SELECT * FROM shipments WHERE order_id = ? ORDER BY id DESC LIMIT 1', [$context['order']['id']]), $values['order_url']);
        }
        if (isset($context['refund'])) {
            $values['refund_amount'] = self::money($context['refund']['amount']);
        }
        if (isset($context['titles'])) {
            $values += ['ebooks' => self::names($context['titles']), 'library_url' => Config::url('/account/library')];
        }
        if (isset($context['quote'])) {
            $quote = $context['quote'];
            $values += [
                'customer_name' => self::firstName($quote['contact_name']),
                'institution' => $quote['institution_name'],
                'city' => $quote['city'],
                'quote_number' => $quote['quote_number'],
                'quote_amount' => $quote['quoted_amount'] === null ? '' : self::money($quote['quoted_amount']),
                'quote_valid_until' => Format::date($quote['quote_valid_until']),
                'quote_url' => Config::url('/account/quotes'),
            ];
        }
        if (isset($context['cart'])) {
            $cart = $context['cart'];
            $values += ['customer_name' => self::firstName($cart['name']), 'items' => self::names($cart['items']), 'cart_total' => Money::format($cart['total']), 'cart_url' => Config::url('/cart')];
        }
        return $values;
    }

    /** @return array<string, string> */
    private static function order(array $order, ?array $items): array
    {
        $items ??= Db::all('SELECT name FROM order_items WHERE order_id = ? ORDER BY id', [$order['id']]);
        return [
            'customer_name' => self::firstName($order['contact_name']),
            'order_number' => $order['order_number'],
            'order_total' => self::money($order['grand_total']),
            'items' => self::names(array_column($items, 'name')),
            'city' => $order['ship_city'] ?? 'no delivery (e-books)',
            'payment_method' => $order['payment_method'] === 'cod' ? 'cash on delivery' : 'paid online',
            'order_url' => Config::url('/account/orders/' . rawurlencode($order['order_number'])),
            'cancel_reason' => rtrim((string) $order['cancel_reason'], '. '),
        ];
    }

    /** @return array<string, string> */
    private static function shipment(?array $shipment, string $orderUrl): array
    {
        return $shipment === null ? [] : [
            'courier' => $shipment['courier'],
            'tracking_number' => $shipment['tracking_number'],
            'tracking_url' => $shipment['tracking_url'] ?? $orderUrl,
            'eta' => $shipment['eta'] === null ? 'soon' : Format::date($shipment['eta']),
        ];
    }

    /** "Indian Polity and 2 more" */
    private static function names(array $names): string
    {
        $more = count($names) - 1;
        return mb_strimwidth((string) ($names[0] ?? ''), 0, 80, '…') . ($more > 0 ? " and $more more" : '');
    }

    private static function firstName(string $name): string
    {
        return strtok(trim($name), ' ') ?: 'there';
    }

    private static function money(string $decimal): string
    {
        return Money::format(Money::paise($decimal));
    }
}
