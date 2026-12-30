<?php
declare(strict_types=1);

namespace Gimt\Store\Checkout;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Messaging\WhatsAppConsent;
use Gimt\Store\Cart\CartService;
use Gimt\Store\Payments\PaymentService;
use Gimt\Store\Shipping\ShippingService;
use Gimt\Support\Counter;
use Gimt\Support\Hooks;
use Gimt\Support\Isbn;
use Gimt\Support\Money;
use Gimt\Support\Settings;
use Gimt\Support\Stock;

/** The checkout quote and order placement. */
final class CheckoutService
{
    /** Every unpaid order keeps stock away from other customers. */
    private const MAX_UNPAID = 3;

    /** CheckoutQuote in api.ts */
    public static function quote(array $user, array $input): array
    {
        $cart = CartService::ofUser($user['id']);
        $lines = $cart === null ? [] : CartService::lines($cart['id']);
        if ($lines === []) {
            throw ApiException::conflict('Your cart is empty.');
        }
        $address = $input['address_id'] === null ? null : self::address($user['id'], $input['address_id']);
        $quote = Quote::build(
            $lines,
            $cart['coupon_code'],
            $user['id'],
            $address === null ? null : ShippingService::rule($address['pincode']),
            $input['shipping_method'],
            $input['payment_method'],
        );
        return [
            'cart' => CartService::show($cart, $user['id'], $quote),
            'serviceable' => $quote->serviceable,
            'message' => match (true) {
                !$quote->hasPhysical => null,
                !$quote->serviceable => self::undeliverable($address['pincode'] ?? null),
                $address === null => 'Choose a delivery address to see the exact delivery charge.',
                default => null,
            },
            'shipping_options' => $quote->shippingOptions(),
            'payment_options' => $quote->paymentOptions(),
        ];
    }

    /**
     * CheckoutResult in api.ts. The same idempotency key always leads to the same order.
     *
     * @param array $input validated CheckoutInput
     */
    public static function place(array $user, array $input): array
    {
        $order = self::earlier($user['id'], $input['idempotency_key'])
            ?? Db::tx(static fn (): array => self::write($user, $input));
        return [
            'order_number' => $order['order_number'],
            'payment_method' => $order['payment_method'],
            'payment' => $order['status'] === 'pending_payment' ? self::startPayment($order) : null,
        ];
    }

    /**
     * Locks in the order cart, products, coupon, counter, and compares everything with what the customer saw
     * before anything is written.
     */
    private static function write(array $user, array $input): array
    {
        $cart = CartService::ofUser($user['id'], lock: true);
        // A parallel request with the same key may have finished while this one waited for the cart.
        $earlier = self::earlier($user['id'], $input['idempotency_key']);
        if ($earlier !== null) {
            return $earlier;
        }
        $productIds = $cart === null ? [] : Db::column('SELECT product_id FROM cart_items WHERE cart_id = ?', [$cart['id']]);
        if ($productIds === []) {
            throw ApiException::conflict('Your cart is empty.');
        }
        Stock::lock($productIds);
        $lines = CartService::lines($cart['id']);
        foreach ($lines as $line) {
            if ($line['issue'] !== null) {
                throw ApiException::outOfStock("{$line['name']}: " . lcfirst($line['issue']) . '. ' . ($line['is_held'] ? 'Pay for that order, or cancel it to order again.' : 'Please update your cart.'));
            }
        }
        $unpaid = Db::column("SELECT order_number FROM orders WHERE user_id = ? AND status = 'pending_payment' ORDER BY id DESC", [$user['id']]);
        if ($input['payment_method'] === 'cashfree' && count($unpaid) >= self::MAX_UNPAID) {
            throw ApiException::conflict('You have ' . count($unpaid) . " unpaid orders. Please pay for {$unpaid[0]} or cancel it first.");
        }

        $needsAddress = in_array('physical', array_column($lines, 'type'), true);
        if ($needsAddress && $input['address_id'] === null) {
            throw ApiException::validation(['address_id' => 'Choose a delivery address.'], 'Choose a delivery address.');
        }
        $address = $needsAddress ? self::address($user['id'], $input['address_id']) : null;
        $phone = $address['phone'] ?? $user['phone'] ?? throw ApiException::validation(['phone' => 'Add your mobile number to your profile first.'], 'Please add your mobile number to your profile first.');
        $quote = Quote::build(
            $lines,
            $cart['coupon_code'],
            $user['id'],
            $address === null ? null : ShippingService::rule($address['pincode']),
            $input['shipping_method'],
            $input['payment_method'],
            lockCoupon: true,
        );
        self::check($quote, $input, $address);

        $orderId = self::insert($quote, $user, $input, $address, $phone);
        $order = Db::one('SELECT * FROM orders WHERE id = ?', [$orderId]);
        if (Settings::whatsappConfigured()) {
            WhatsAppConsent::atCheckout($user, $order);
        }
        if ($order['payment_method'] === 'cod' || $quote->totals['grand_total'] === 0) {
            OrderService::confirm($order, $order['payment_method'] === 'cod' ? 'Order placed. Please keep the amount ready in cash when it arrives.' : 'Order placed. There is nothing to pay.');
        } else {
            Hooks::fire('order.payment_pending', $order);
        }
        return Db::one('SELECT * FROM orders WHERE id = ?', [$orderId]);
    }

    private static function check(Quote $quote, array $input, ?array $address): void
    {
        if (!$quote->serviceable) {
            $message = self::undeliverable($address['pincode']);
            throw ApiException::validation(['address_id' => $message], $message);
        }
        if ($quote->shipping !== null && $input['shipping_method'] !== null && $quote->shipping['code'] !== $input['shipping_method']) {
            throw ApiException::validation(['shipping_method' => 'This delivery option is no longer available. Please choose another.']);
        }
        $problem = $input['payment_method'] === 'cod' ? $quote->codProblem : $quote->onlineProblem;
        if ($problem !== null) {
            throw ApiException::validation(['payment_method' => $problem], $problem);
        }
        if (Money::paise($input['expected_total']) !== $quote->totals['grand_total']) {
            throw $quote->couponMessage === null ? ApiException::priceChanged() : ApiException::priceChanged("$quote->couponMessage Please review the new total.");
        }
    }

    private static function insert(Quote $quote, array $user, array $input, ?array $address, string $phone): int
    {
        $isCod = $input['payment_method'] === 'cod';
        $amounts = array_map(Money::decimal(...), array_diff_key($quote->totals, ['item_count' => 1, 'product_discount' => 1, 'you_save' => 1, 'free_shipping_gap' => 1]));
        $orderId = Db::insert('orders', [
            'order_number' => Counter::orderNumber(),
            'user_id' => $user['id'],
            'idempotency_key' => $input['idempotency_key'],
            'status' => 'pending_payment',
            'payment_method' => $input['payment_method'],
            'item_count' => $quote->totals['item_count'],
            'has_physical' => $quote->hasPhysical,
            'has_digital' => $quote->hasDigital,
            'coupon_code' => $quote->coupon['code'] ?? null,
            'shipping_method' => $quote->shipping['code'] ?? null,
            'contact_name' => $address['name'] ?? $user['name'],
            'contact_email' => $user['email'],
            'contact_phone' => $phone,
            'ship_line1' => $address['line1'] ?? null,
            'ship_line2' => $address['line2'] ?? null,
            'ship_landmark' => $address['landmark'] ?? null,
            'ship_city' => $address['city'] ?? null,
            'ship_state' => $address['state'] ?? null,
            'ship_pincode' => $address['pincode'] ?? null,
            'gstin' => $input['gstin'],
            'business_name' => $input['business_name'],
            'customer_note' => $input['customer_note'],
            'whatsapp_opt_in' => $input['whatsapp_opt_in'] && Settings::whatsappConfigured(),
            'expires_at' => $isCod ? null : date('Y-m-d H:i:s', time() + 60 * Settings::get('unpaid_order_minutes')),
        ] + $amounts);
        Db::insertMany('order_items', array_map(static fn (array $line): array => [
            'order_id' => $orderId,
            'product_id' => $line['product_id'],
            'type' => $line['type'],
            'name' => $line['name'],
            'slug' => $line['slug'],
            'sku' => $line['sku'],
            'isbn13' => Isbn::shown($line['isbn13']),
            'image' => $line['image'],
            'hsn_code' => $line['hsn_code'],
            'mrp' => Money::decimal($line['mrp']),
            'price' => Money::decimal($line['price']),
            'cost_price' => $line['cost_price'],
            'qty' => $line['qty'],
            'discount' => Money::decimal($line['discount']),
            'gst_rate' => $line['gst_rate'],
            'tax_amount' => Money::decimal($line['tax']),
            'line_total' => Money::decimal($line['total']),
        ], $quote->lines));
        Stock::reserve(array_column($quote->lines, 'qty', 'product_id'), $orderId);
        if ($isCod) {
            Db::insert('payments', ['order_id' => $orderId, 'gateway' => 'cod', 'amount' => $amounts['grand_total'], 'status' => 'pending', 'method' => 'cash']);
        } elseif ($quote->totals['grand_total'] > 0) {
            OrderService::event($orderId, 'pending_payment', 'Waiting for your payment.', $user['id']);
        }
        return $orderId;
    }

    private static function startPayment(array $order): array
    {
        try {
            return PaymentService::start($order['id']);
        } catch (ApiException $e) {
            // The order exists: tell the browser which one, so the customer can pay for it later.
            throw new ApiException($e->errorCode, $e->getMessage(), $e->status, $e->fields, $e->headers, ['order_number' => $order['order_number']]);
        }
    }

    private static function earlier(int $userId, string $key): ?array
    {
        return Db::one('SELECT * FROM orders WHERE user_id = ? AND idempotency_key = ?', [$userId, $key]);
    }

    private static function address(int $userId, int $addressId): array
    {
        return Db::one('SELECT * FROM addresses WHERE id = ? AND user_id = ?', [$addressId, $userId])
            ?? throw ApiException::notFound('This address no longer exists. Please choose another.');
    }

    private static function undeliverable(?string $pincode): string
    {
        return $pincode === null ? 'Delivery is not available right now.' : "Sorry, we do not deliver to PIN code $pincode yet.";
    }
}
