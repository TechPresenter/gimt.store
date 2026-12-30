<?php
declare(strict_types=1);

namespace Gimt\Email;

use Closure;
use Gimt\Core\Config;
use Gimt\Core\Db;
use Gimt\Support\Format;
use Gimt\Support\Money;
use Gimt\Support\ProductCards;
use Gimt\Support\Settings;

/**
 * What one mail is about: the values of its variables, and the rows its blocks show. Rows are database rows.
 * with() adds to a copy, so a context can be shared between mails.
 */
final class Context
{
    /** How far the order in the preview of a mail has got. */
    private const EXAMPLE_STATUS = [
        'payment_pending' => 'pending_payment', 'order_processing' => 'processing', 'order_packed' => 'packed', 'order_shipped' => 'shipped', 'order_out_for_delivery' => 'out_for_delivery',
        'order_delivered' => 'delivered', 'order_cancelled' => 'cancelled', 'order_returned' => 'returned', 'refund' => 'returned',
        'return_approved' => 'delivered', 'return_rejected' => 'delivered',
    ];
    /** Mails whose example order was paid online. */
    private const EXAMPLE_ONLINE = ['payment_received', 'payment_pending', 'order_cancelled', 'order_returned', 'refund', 'ebook_ready', 'ebook_bought'];

    /** @var array<string, ?string> */
    public array $variables;
    /** What happens to every web address of the mail, e.g. counting clicks. */
    public Closure $link;
    /** @var array{order?: array, items?: list<array>, shipment?: array, quote?: array, quote_items?: list<array>, facts?: array<string, string>, coupon?: ?array, products?: list<int>, titles?: list<string>, safety?: string} */
    public array $data = [];
    public ?string $unsubscribeUrl = null;
    public ?string $pixelUrl = null;

    public function __construct()
    {
        $this->link = static fn (string $url): string => $url;
        $this->variables = [
            'store_name' => Settings::get('store_name'),
            'store_url' => Config::url('/'),
            'support_phone' => Settings::get('support_phone'),
            'support_email' => Settings::get('support_email'),
            'support_hours' => Settings::get('support_hours'),
        ];
    }

    /**
     * @param array<string, ?string> $variables
     * @param array<string, mixed> $data
     */
    public function with(array $variables, array $data = []): self
    {
        $copy = clone $this;
        $copy->variables = $variables + $copy->variables;
        $copy->data = $data + $copy->data;
        return $copy;
    }

    public function person(?string $name): self
    {
        $name = trim((string) $name);
        $first = preg_split('/\s+/u', $name)[0];
        // "Dr. Rao" or "A. Verma": the first word alone would be no name.
        return $this->with(['customer_name' => $name, 'first_name' => str_ends_with($first, '.') || mb_strlen($first) < 2 ? $name : $first]);
    }

    public function order(array $order, ?array $items = null): self
    {
        $isCod = $order['payment_method'] === 'cod';
        return $this->person($order['contact_name'])->with([
            'order_number' => $order['order_number'],
            'order_total' => self::money($order['grand_total']),
            'order_date' => Format::date($order['placed_at'] ?? $order['created_at'] ?? null),
            'payment_method' => $isCod ? 'Cash on delivery' : 'Paid online',
            'cod_amount' => $isCod && ($order['payment_status'] ?? 'unpaid') === 'unpaid' ? self::money($order['grand_total']) : '',
            'invoice_number' => $order['invoice_number'] ?? '',
            'delivery_city' => $order['ship_city'] ?? '',
            'order_url' => Config::url('/account/orders/' . rawurlencode($order['order_number'])),
        ], ['order' => $order, 'items' => $items ?? Db::all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', [$order['id']])]);
    }

    public function shipment(array $shipment): self
    {
        return $this->with([
            'courier' => $shipment['courier'],
            'tracking_number' => $shipment['tracking_number'],
            'tracking_url' => ($shipment['tracking_url'] ?? null) ?: ($this->variables['order_url'] ?? ''),
            'expected_date' => Format::date($shipment['eta'] ?? null),
        ], ['shipment' => $shipment]);
    }

    public function quote(array $quote, ?array $items = null): self
    {
        return $this->person($quote['contact_name'])->with([
            'quote_number' => $quote['quote_number'],
            'institution_name' => $quote['institution_name'] ?? '',
            'quote_amount' => $quote['quoted_amount'] === null ? '' : self::money($quote['quoted_amount']),
            'quote_valid_until' => Format::date($quote['quote_valid_until']),
            'quote_message' => $quote['quote_message'] ?? '',
            // Without an account there is no page to answer on, only the e-mail.
            'quote_url' => $quote['user_id'] === null ? '' : Config::url('/account/quotes'),
        ], ['quote' => $quote, 'quote_items' => $items ?? Db::all('SELECT * FROM bulk_quote_items WHERE quote_id = ? ORDER BY id', [$quote['id']])]);
    }

    /** @param array $cart row of carts */
    public function cart(array $cart): self
    {
        $lines = Db::pairs('SELECT product_id, qty FROM cart_items WHERE cart_id = ? ORDER BY id DESC', [$cart['id']]);
        $cards = ProductCards::byIds(array_keys($lines));
        $total = array_sum(array_map(static fn (array $card): int => Money::paise($card['price']) * $lines[$card['id']], $cards));
        return $this->with(['cart_total' => $total > 0 ? Money::format($total) : '', 'cart_count' => (string) array_sum(array_intersect_key($lines, array_flip(array_column($cards, 'id'))))], ['products' => array_column($cards, 'id')]);
    }

    /** @param ?int $oldPrice paise, when this is about a lower price */
    public function product(int $id, ?int $oldPrice = null): self
    {
        $card = ProductCards::byIds([$id])[0] ?? null;
        return $this->with([
            'product_name' => $card['name'] ?? '',
            'product_price' => $card === null ? '' : self::money($card['price']),
            'product_old_price' => $oldPrice === null ? '' : Money::format($oldPrice),
            'product_url' => $card === null ? '' : Config::url("/product/{$card['slug']}"),
        ], ['products' => $card === null ? [] : [$id]]);
    }

    /** The personal coupon of a flow; null = this person has none. */
    public function coupon(?array $coupon): self
    {
        return $this->with([
            'coupon_code' => $coupon['code'] ?? '',
            'coupon_value' => $coupon === null ? '' : self::couponValue($coupon),
            'coupon_ends' => $coupon === null ? '' : Format::date($coupon['ends_at']),
        ], ['coupon' => $coupon]);
    }

    public static function couponValue(array $coupon): string
    {
        return match ($coupon['type']) {
            'percent' => (float) $coupon['value'] . '% off',
            'fixed' => self::money($coupon['value']) . ' off',
            'free_shipping' => 'Free delivery',
        };
    }

    public static function money(string|int|float|null $rupees): string
    {
        return Money::format(Money::paise($rupees));
    }

    /**
     * Example data for the preview in the editor: real products of the shop, an invented customer.
     *
     * @param list<string> $groups see config/email.php "variables"
     * @param ?string $about key of the mail or trigger, which decides how far the order has got
     */
    public static function example(array $groups, ?string $about = null): self
    {
        $context = new self();
        foreach (Schema::variables(array_diff($groups, ['store'])) as $name => [, $example]) {
            $context->variables[$name] ??= str_replace('https://gimt.store', Config::url(), $example);
        }
        $cards = ProductCards::find('1', [], 'p.sold_count DESC, p.id', 3);
        $items = array_map(static fn (array $card): array => [
            'product_id' => $card['id'], 'type' => $card['type'], 'name' => $card['name'], 'slug' => $card['slug'], 'image' => $card['image'],
            'price' => $card['price'], 'qty' => 1,
        ], $cards);
        $total = array_sum(array_map(static fn (array $card): int => Money::paise($card['price']), $cards));
        $order = [
            'id' => 0, 'order_number' => 'GIMT2456', 'invoice_number' => 'GS/2026-27/000123', 'status' => self::EXAMPLE_STATUS[$about ?? ''] ?? 'placed',
            'payment_method' => in_array($about, self::EXAMPLE_ONLINE, true) ? 'cashfree' : 'cod', 'payment_status' => in_array($about, self::EXAMPLE_ONLINE, true) && $about !== 'payment_pending' ? 'paid' : 'unpaid',
            'subtotal' => Money::decimal($total), 'coupon_code' => null, 'coupon_discount' => '0.00', 'shipping_total' => '0.00', 'cod_fee' => '0.00', 'grand_total' => Money::decimal($total),
            'has_physical' => 1, 'has_digital' => 0, 'contact_name' => 'Asha Verma', 'ship_line1' => '12 MG Road', 'ship_line2' => null, 'ship_landmark' => 'Near City Library',
            'ship_city' => 'Lucknow', 'ship_state' => 'Uttar Pradesh', 'ship_pincode' => '226001', 'placed_at' => date('Y-m-d H:i:s'),
        ];
        $quoteItems = [['description' => 'NCERT Mathematics, class 10', 'qty' => 120, 'quoted_price' => '165.00'], ['description' => 'Practical notebook, 120 pages', 'qty' => 240, 'quoted_price' => '48.00']];
        $data = match (true) {
            in_array('order', $groups, true) => ['order' => $order, 'items' => $items, 'titles' => ['UPSC Prelims Practice Papers (PDF)', 'Quantitative Aptitude Short Notes (PDF)']],
            in_array('quote', $groups, true) => ['quote' => ['quoted_amount' => '48500.00', 'quote_valid_until' => date('Y-m-d', strtotime('+14 days'))], 'quote_items' => $quoteItems],
            in_array('alert', $groups, true) => ['facts' => ['Customer' => 'Asha Verma', 'Total' => '₹1,247', 'Payment' => 'Cash on delivery', 'City' => 'Lucknow']],
            default => [],
        };
        if (in_array('order', $groups, true)) {
            $context = $context->order($order, $items);
        }
        if (in_array('coupon', $groups, true)) {
            $context = $context->coupon(['code' => 'THANKS-7KQ4MX', 'type' => 'percent', 'value' => '10.00', 'max_discount' => '200.00', 'min_subtotal' => '499.00', 'ends_at' => date('Y-m-d 23:59:59', strtotime('+7 days'))]);
        }
        return in_array('product', $groups, true) && $cards !== []
            ? $context->product($cards[0]['id'], (int) round(Money::paise($cards[0]['price']) * 1.2, -2))
            : $context->with([], $data + ['products' => array_column($cards, 'id')]);
    }
}
