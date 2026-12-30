<?php
declare(strict_types=1);

namespace Gimt\Seed;

use DateTimeImmutable;
use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderRules;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Orders\ReturnService;
use Gimt\Store\Shipping\ShippingService;
use Gimt\Support\Counter;
use Gimt\Support\Money;
use Gimt\Support\Settings;

/**
 * Two months of growing sales. Each order runs through the same steps, texts and arithmetic as a real one
 * (OrderRules, OrderService, PaymentService, ReturnService), only with the clock set back, and stops at the
 * present moment. Payments are marked as simulated, so refunds can be tried out in the admin panel.
 */
final class Orders
{
    private const TOTAL = 180;
    private const DAYS = 60;
    private const TODAY = 6;
    /** Orders per day at the end compared with the beginning. */
    private const GROWTH = 3.5;
    /** The newest order number; the counter goes on from here. */
    private const LAST_NUMBER = 2456;
    private const COD_PERCENT = 34;
    private const CANCELLED_PERCENT = 6;
    private const UNPAID_PERCENT = 3;
    /** Products with less stock than this are never part of an order that puts stock back. */
    private const SAFE_STOCK = 25;
    private const STATUSES = ['placed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered'];
    private const HOURS = [8 => 2, 9 => 4, 10 => 7, 11 => 8, 12 => 7, 13 => 5, 14 => 4, 15 => 4, 16 => 5, 17 => 6, 18 => 7, 19 => 8, 20 => 9, 21 => 9, 22 => 5];

    private readonly Dice $dice;
    private readonly int $now;
    private readonly array $data;
    /** @var array<int, array> products by id, with paise and Unix times */
    private array $products;
    private array $ids;
    private array $customers;
    private array $coupons;
    private array $deals;
    private array $methods;
    /** @var array<string, int> user ids of staff by role */
    private array $staff;
    /** @var array<int, array<int, true>> products each customer has bought */
    private array $bought = [];
    /** @var array<int, int> confirmed orders per customer */
    private array $confirmed = [];
    /** @var array<int, array<string, int>> uses of each coupon per customer */
    private array $couponUses = [];
    /** @var array<string, list<array>> rows waiting to be written, by table */
    private array $rows = [];

    private function __construct()
    {
        $this->dice = new Dice(180);
        $this->now = time();
        $this->data = Data::load('content/orders');
        $this->products = array_column(array_map(static fn (array $p): array => [
            'mrp' => Money::paise($p['mrp']),
            'price' => Money::paise($p['price']),
            'published' => strtotime($p['published_at']),
        ] + $p, Db::all(
            'SELECT p.*, c.slug AS category, c.parent_id, pb.isbn13 FROM products p JOIN categories c ON c.id = p.category_id LEFT JOIN product_books pb ON pb.product_id = p.id ORDER BY p.id',
        )), null, 'id');
        $this->ids = array_column($this->products, 'id', 'sku');
        $this->customers = array_column(Db::all(
            "SELECT u.id, u.name, u.email, u.created_at, a.phone, a.line1, a.line2, a.landmark, a.city, a.state, a.pincode
             FROM users u JOIN addresses a ON a.user_id = u.id AND a.is_default = 1 WHERE u.role = 'customer' AND u.is_demo = 1 ORDER BY u.id",
        ), null, 'name');
        $this->coupons = array_column(Db::all('SELECT c.*, k.slug AS category FROM coupons c LEFT JOIN categories k ON k.id = c.category_id'), null, 'code');
        $this->deals = array_column(Db::all('SELECT product_id, deal_price, starts_at FROM deals'), null, 'product_id');
        $this->methods = array_column(ShippingService::methods(), null, 'code');
        $this->staff = Db::pairs("SELECT role, id FROM users WHERE role <> 'customer'");
    }

    public static function run(): string
    {
        return (new self())->simulate();
    }

    private function simulate(): string
    {
        $plans = $this->plans();
        Db::insert('counters', ['name' => 'order', 'value' => self::LAST_NUMBER - count($plans)]);
        foreach ($plans as $plan) {
            $this->order($plan);
        }
        $this->numberInvoices();
        foreach (['orders', 'order_items', 'order_events', 'payments', 'shipments', 'refunds', 'return_requests', 'coupon_redemptions', 'digital_entitlements'] as $table) {
            Db::insertMany($table, $this->rows[$table]);
        }
        Db::exec('UPDATE coupons SET used_count = (SELECT COUNT(*) FROM coupon_redemptions r WHERE r.coupon_id = coupons.id), updated_at = updated_at');
        return count($plans) . ' orders, ' . count($this->rows['return_requests']) . ' returns, ' . count($this->rows['refunds']) . ' refunds';
    }

    // ── What is ordered when ────────────────────────────────

    /** @return list<array> orders to simulate, oldest first; made-up ones have no items yet */
    private function plans(): array
    {
        $plans = array_map(fn (array $plan): array => ['at' => $this->momentOn($plan['days'], $plan['days'] === 0)] + $plan, $this->data['scripted']);
        for ($i = 1; $i < self::TODAY; $i++) {
            $plans[] = ['at' => $this->momentOn(0, true), 'until' => 'placed'];
        }
        $plans[] = ['at' => $this->now - 8 * 60, 'until' => 'pending_payment'];
        while (count($plans) < self::TOTAL) {
            // The inverse of a volume that grows in a straight line to GROWTH times its first value.
            $share = (sqrt(1 + (self::GROWTH ** 2 - 1) * $this->dice->fraction()) - 1) / (self::GROWTH - 1);
            $plans[] = ['at' => $this->momentOn(max(1, self::DAYS - (int) floor($share * self::DAYS)), false)];
        }
        usort($plans, static fn (array $a, array $b): int => $a['at'] <=> $b['at']);
        return $plans;
    }

    private function momentOn(int $daysAgo, bool $isToday): int
    {
        $midnight = strtotime("today -$daysAgo days");
        if ($isToday) {
            return $midnight + (int) (max(0, $this->now - $midnight - 900) * (0.25 + 0.7 * $this->dice->fraction()));
        }
        return $midnight + $this->dice->weighted(self::HOURS) * 3600 + $this->dice->int(0, 3599);
    }

    /** Fills in what a made-up order leaves open. */
    private function complete(array $plan): array
    {
        $at = $plan['at'];
        $customer = isset($plan['customer']) ? $this->customers[$plan['customer']] : $this->dice->pick(array_filter(
            $this->customers,
            static fn (array $c): bool => strtotime($c['created_at']) < $at - 600 && $c['email'] !== Accounts::DEMO_EMAIL,
        ));
        if (isset($plan['items'])) {
            $items = [];
            foreach ($plan['items'] as $sku => $qty) {
                $items[$this->ids[$sku]] = $qty;
            }
        } else {
            if (!isset($plan['until']) && $at < $this->now - 2 * 86400) {
                $plan['until'] = match (true) {
                    $this->dice->chance(self::CANCELLED_PERCENT) => 'cancelled',
                    $this->dice->chance(self::UNPAID_PERCENT) => 'expired',
                    default => 'delivered',
                };
                $plan['reason'] = $this->dice->weighted($this->data['cancel_reasons']);
            }
            $items = $this->basket($customer['id'], $at, in_array($plan['until'] ?? '', ['cancelled', 'expired', 'pending_payment'], true));
        }
        return ['customer' => $customer, 'items' => $items] + $plan + ['until' => 'delivered', 'coupon' => null];
    }

    /** @return array<int, int> product id => qty; the first product sets the theme of the basket */
    private function basket(int $userId, int $at, bool $goesBack): array
    {
        $size = $this->dice->weighted([1 => 12, 2 => 20, 3 => 26, 4 => 20, 5 => 14, 6 => 8]);
        $weights = [];
        foreach ($this->products as $id => $product) {
            $isDigital = $product['type'] === 'digital';
            $hasStock = $isDigital || $product['stock_qty'] >= self::SAFE_STOCK || (!$goesBack && $at < $this->now - 6 * 86400);
            if ($product['published'] < $at && $hasStock && !isset($this->bought[$userId][$id])) {
                $weights[$id] = (int) (sqrt($product['sold_count']) / ($isDigital ? 2 : 1)) + 1;
            }
        }
        $items = [];
        while (count($items) < $size) {
            $theme = array_key_first($items);
            $pool = $theme !== null && $this->dice->chance(60)
                ? array_filter($weights, fn (int $id): bool => $this->products[$id]['parent_id'] === $this->products[$theme]['parent_id'], ARRAY_FILTER_USE_KEY)
                : $weights;
            $id = $this->dice->weighted($pool === [] ? $weights : $pool);
            $product = $this->products[$id];
            $isSmall = $product['type'] === 'physical' && !$product['is_book'] && $product['price'] < 20_000;
            $items[$id] = $isSmall && $product['stock_qty'] >= self::SAFE_STOCK && $this->dice->chance(35) ? $this->dice->int(2, 3) : 1;
            unset($weights[$id]);
        }
        return $items;
    }

    // ── One order ───────────────────────────────────────────

    private function order(array $plan): void
    {
        $plan = $this->complete($plan);
        ['at' => $at, 'customer' => $customer, 'until' => $until] = $plan;
        $lines = array_map(fn (int $id, int $qty): array => $this->line($id, $qty, $at), array_keys($plan['items']), $plan['items']);
        $hasPhysical = in_array('physical', array_column($lines, 'type'), true);
        $hasDigital = in_array('digital', array_column($lines, 'type'), true);
        $rule = $hasPhysical ? ShippingService::rule($customer['pincode']) : ShippingService::ANYWHERE;

        [$coupon, $covered, $eligible] = $this->coupon($plan, $lines, $customer['id'], $hasPhysical);
        $lines = OrderRules::priceLines($lines, $coupon === null ? 0 : OrderRules::couponDiscount($coupon, $eligible), $covered);
        $method = !$hasPhysical ? null : $this->methods[$this->dice->chance(14) && $rule['days'] === 0 ? 'express' : OrderRules::STANDARD];
        $shipping = 0;
        if ($method !== null) {
            $physical = array_filter($lines, static fn (array $line): bool => $line['type'] === 'physical');
            $grams = array_sum(array_map(static fn (array $line): int => $line['weight_grams'] * $line['qty'], $physical));
            $shipping = OrderRules::shippingCharge($method, $grams, array_sum(array_column($physical, 'total')), $rule['extra'], ($coupon['type'] ?? '') === 'free_shipping');
        }
        $totals = OrderRules::totals($lines, $shipping);
        $codAllowed = OrderRules::codProblem(true, $hasDigital, $rule['cod'], $totals['grand_total'], 0, Money::paise(Settings::get('cod_max_order'))) === null;
        $isCod = $codAllowed && !in_array($until, ['expired', 'pending_payment'], true) && ($plan['cod'] ?? (!isset($plan['days']) && $this->dice->chance(self::COD_PERCENT)));

        $order = [
            'id' => count($this->rows['orders'] ?? []) + 1,
            'order_number' => Counter::orderNumber(),
            'invoice_number' => null,
            'user_id' => $customer['id'],
            'status' => 'pending_payment',
            'payment_method' => $isCod ? 'cod' : 'cashfree',
            'payment_status' => 'unpaid',
            'item_count' => $totals['item_count'],
            'has_physical' => $hasPhysical,
            'has_digital' => $hasDigital,
            'mrp_total' => Money::decimal($totals['mrp_total']),
            'subtotal' => Money::decimal($totals['subtotal']),
            'coupon_code' => $coupon['code'] ?? null,
            'coupon_discount' => Money::decimal($totals['coupon_discount']),
            'shipping_method' => $method['code'] ?? null,
            'shipping_total' => Money::decimal($shipping),
            'tax_total' => Money::decimal($totals['tax_total']),
            'grand_total' => Money::decimal($totals['grand_total']),
            'refunded_total' => '0.00',
            'contact_name' => $customer['name'],
            'contact_email' => $customer['email'],
            'contact_phone' => $customer['phone'],
        ];
        foreach (['line1', 'line2', 'landmark', 'city', 'state', 'pincode'] as $field) {
            $order["ship_$field"] = $hasPhysical ? $customer[$field] : null;
        }
        $order += [
            'customer_note' => $hasPhysical && !isset($plan['days']) && $this->dice->chance(8) ? $this->dice->pick($this->data['customer_notes']) : null,
            'is_demo' => true,
            'stock_released' => false,
            'expires_at' => null,
            'placed_at' => null,
            'delivered_at' => null,
            'cancelled_at' => null,
            'cancel_reason' => null,
            'created_at' => self::time($at),
            'updated_at' => self::time($at),
        ];
        $itemIds = $this->items($order['id'], $lines);
        $this->rows['orders'][] = $this->live($order, $plan, $lines, $itemIds, $totals['grand_total'], $method, $rule['days'], $coupon);
    }

    /** Lets time pass for a new order and returns its row as it stands now. */
    private function live(array $order, array $plan, array $lines, array $itemIds, int $total, ?array $method, int $extraDays, ?array $coupon): array
    {
        $at = $plan['at'];
        $until = $plan['until'];
        $isCod = $order['payment_method'] === 'cod';
        $payment = [
            'id' => count($this->rows['payments'] ?? []) + 1,
            'order_id' => $order['id'],
            'gateway' => $isCod ? 'cod' : 'simulator',
            'gateway_order_id' => $isCod ? null : "{$order['order_number']}-1",
            'gateway_payment_id' => null,
            'amount' => $order['grand_total'],
            'status' => $isCod ? 'pending' : 'created',
            'method' => $isCod ? 'cash' : null,
            'paid_at' => null,
            'created_at' => self::time($at),
            'updated_at' => self::time($at),
        ];
        $placed = $at;
        if (!$isCod) {
            $expires = $at + 60 * Settings::get('unpaid_order_minutes');
            $this->event($order['id'], 'pending_payment', 'Waiting for your payment.', $at, $order['user_id']);
            if ($until === 'pending_payment') {
                $this->rows['payments'][] = $payment;
                return ['expires_at' => self::time($expires)] + $order;
            }
            if ($until === 'expired') {
                $this->rows['payments'][] = ['status' => 'expired', 'updated_at' => self::time($expires)] + $payment;
                return $this->cancel($order, OrderService::EXPIRED, $expires, null);
            }
            $placed = min($this->now, $placed + $this->dice->int(50, 360));
            $payment = [
                'gateway_payment_id' => sprintf('SIM%012X', 0xA1000000000 + $this->dice->int(0, 0xFFFFFFFF)),
                'status' => 'success',
                'method' => $this->dice->weighted($this->data['payment_methods']),
                'paid_at' => self::time($placed),
                'updated_at' => self::time($placed),
            ] + $payment;
        }

        // Confirmed: OrderService::confirm()
        $userId = $order['user_id'];
        $this->confirmed[$userId] = ($this->confirmed[$userId] ?? 0) + 1;
        foreach ($plan['items'] as $productId => $qty) {
            $this->bought[$userId][$productId] = true;
        }
        $order = ['status' => 'placed', 'payment_status' => $isCod ? 'unpaid' : 'paid', 'placed_at' => self::time($placed), 'updated_at' => self::time($placed)] + $order;
        $this->event($order['id'], 'placed', $isCod ? 'Order placed. Please keep the amount ready in cash when it arrives.' : 'Payment of ' . Money::format($total) . ' received. Your order is confirmed.', $placed);
        $confirmation = $isCod ? null : $placed;
        $staff = $this->staff['orders'];

        if ($until === 'cancelled') {
            $cancelled = $placed + $this->dice->int(30, 300) * 60;
            if ($cancelled < $this->now) {
                $order = $this->cancel($order, $plan['reason'], $cancelled, $userId);
                if ($isCod) {
                    $payment = ['status' => 'expired', 'updated_at' => self::time($cancelled)] + $payment;
                } else {
                    $this->event($order['id'], 'refund_due', 'We will refund ' . Money::format($total) . ' for this order.', $cancelled);
                    $refunded = self::working($cancelled + $this->dice->int(60, 400) * 60);
                    if (($plan['refund'] ?? true) && $refunded < $this->now) {
                        [$order, $payment] = $this->refund($order, $payment, $total, $total, $plan['reason'], $refunded);
                    }
                }
            }
        } elseif (!$order['has_physical']) {
            $order = ['status' => 'delivered', 'delivered_at' => self::time($placed)] + $order;
            $this->event($order['id'], 'delivered', 'Your files are ready in your digital library.', $placed);
        } else {
            $shipment = null;
            foreach ($this->schedule($placed, $method, $extraDays) as $status => $when) {
                if ($when > $this->now || date('Y-m-d', $placed) === date('Y-m-d', $this->now) || array_search($status, self::STATUSES, true) > array_search($until, self::STATUSES, true)) {
                    break;
                }
                $message = null;
                if ($status === 'processing' && $isCod) {
                    $confirmation = $when;
                } elseif ($status === 'shipped') {
                    $shipment = $this->shipment($order['id'], $when, $method['eta_max_days'] + $extraDays);
                    $message = "Shipped with {$shipment['courier']}, tracking number {$shipment['tracking_number']}.";
                } elseif ($status === 'out_for_delivery') {
                    $shipment['status'] = $status;
                } elseif ($status === 'delivered') {
                    $shipment = ['status' => $status, 'delivered_at' => self::time($when)] + $shipment;
                    $order['delivered_at'] = self::time($when);
                    if ($isCod) {
                        $order['payment_status'] = 'paid';
                        $payment = ['status' => 'success', 'paid_at' => self::time($when), 'updated_at' => self::time($when)] + $payment;
                    }
                }
                $order = ['status' => $status, 'updated_at' => self::time($when)] + $order;
                $this->event($order['id'], $status, $message, $when, $staff);
            }
            if ($shipment !== null) {
                $this->rows['shipments'][] = $shipment;
            }
            if (isset($plan['return']) && $order['status'] === 'delivered') {
                [$order, $payment] = $this->returned($order, $payment, $plan['return'], $lines, $itemIds, $total);
            }
        }

        $this->rows['payments'][] = $payment;
        if ($order['status'] !== 'cancelled' && $coupon !== null) {
            $this->couponUses[$userId][$coupon['code']] = ($this->couponUses[$userId][$coupon['code']] ?? 0) + 1;
            $this->rows['coupon_redemptions'][] = ['coupon_id' => $coupon['id'], 'user_id' => $userId, 'order_id' => $order['id'], 'amount' => $order['coupon_discount'], 'created_at' => self::time($placed)];
        }
        $this->entitle($order, $lines, $itemIds, $placed);
        // Read by numberInvoices(): the moment the invoice was due.
        return ['invoice_number' => $confirmation] + $order;
    }

    /** @return array<string, int> status => time of the staff and courier steps */
    private function schedule(int $placed, array $method, int $extraDays): array
    {
        $isExpress = $method['code'] !== OrderRules::STANDARD;
        $processing = self::working($placed + $this->dice->int(20, 200) * 60);
        $packed = self::working($processing + $this->dice->int(30, 240) * 60);
        $shipped = self::working($packed + $this->dice->int(40, $isExpress ? 120 : 360) * 60);
        $days = $extraDays + ($isExpress ? 1 : $this->dice->int(2, 4));
        $out = strtotime(date('Y-m-d', $shipped) . " +$days days 08:20") + $this->dice->int(0, 100) * 60;
        if (date('N', $out) === '7') {
            $out += 86400;
        }
        return ['processing' => $processing, 'packed' => $packed, 'shipped' => $shipped, 'out_for_delivery' => $out, 'delivered' => $out + $this->dice->int(90, 480) * 60];
    }

    /** The next moment staff are at work: Monday to Saturday, 9 AM to 7 PM. */
    private static function working(int $time): int
    {
        $minutes = (int) date('G', $time) * 60 + (int) date('i', $time);
        if ($minutes >= 19 * 60) {
            $time = strtotime(date('Y-m-d', $time) . ' +1 day 09:05') + $minutes % 50 * 60;
        } elseif ($minutes < 9 * 60) {
            $time = strtotime(date('Y-m-d', $time) . ' 09:05') + $minutes % 50 * 60;
        }
        return date('N', $time) === '7' ? $time + 86400 : $time;
    }

    private function line(int $productId, int $qty, int $at): array
    {
        $product = $this->products[$productId];
        $deal = $this->deals[$productId] ?? null;
        $price = $deal !== null && strtotime($deal['starts_at']) <= $at ? Money::paise($deal['deal_price']) : $product['price'];
        return ['product_id' => $productId, 'qty' => $qty, 'price' => $price] + $product;
    }

    /** @return array{?array, list<int>, int} coupon, keys of the covered lines, their value in paise */
    private function coupon(array $plan, array $lines, int $userId, bool $hasPhysical): array
    {
        $isMadeUp = !isset($plan['days']);
        $isFirst = !isset($this->confirmed[$userId]);
        $codes = $isMadeUp ? ($this->dice->chance($isFirst ? 60 : 30) ? $this->dice->some(array_keys($this->coupons), count($this->coupons)) : []) : array_filter([$plan['coupon']]);
        if ($isFirst && $isMadeUp && $codes !== []) {
            $codes = ['WELCOME10', ...$codes];
        }
        foreach ($codes as $code) {
            $coupon = $this->coupons[$code];
            $covered = array_keys(array_filter($lines, static fn (array $line): bool => $coupon['category'] === null || $line['category'] === $coupon['category']));
            $eligible = array_sum(array_map(static fn (int $key): int => $lines[$key]['price'] * $lines[$key]['qty'], $covered));
            $fits = $covered !== [] && $eligible >= Money::paise($coupon['min_subtotal'])
                && ($coupon['type'] !== 'free_shipping' || $hasPhysical)
                && (!$coupon['first_order_only'] || $isFirst)
                && ($coupon['per_user_limit'] === null || ($this->couponUses[$userId][$code] ?? 0) < $coupon['per_user_limit']);
            if ($fits) {
                return [$coupon, $covered, $eligible];
            }
        }
        return [null, [], 0];
    }

    /** @return list<int> ids of the order_items rows, in line order */
    private function items(int $orderId, array $lines): array
    {
        $ids = [];
        foreach ($lines as $line) {
            $ids[] = $id = count($this->rows['order_items'] ?? []) + 1;
            $this->rows['order_items'][] = [
                'id' => $id,
                'order_id' => $orderId,
                'mrp' => Money::decimal($line['mrp']),
                'price' => Money::decimal($line['price']),
                'discount' => Money::decimal($line['discount']),
                'tax_amount' => Money::decimal($line['tax']),
                'line_total' => Money::decimal($line['total']),
                'returned_qty' => 0,
            ] + array_intersect_key($line, array_flip(['product_id', 'type', 'name', 'slug', 'sku', 'isbn13', 'image', 'hsn_code', 'cost_price', 'qty', 'gst_rate']));
        }
        return $ids;
    }

    private function shipment(int $orderId, int $when, int $etaDays): array
    {
        return [
            'order_id' => $orderId,
            'courier' => $this->dice->weighted($this->data['couriers']),
            'tracking_number' => sprintf('DEMO%08d', $this->dice->int(1, 99_999_999)),
            'status' => 'shipped',
            'eta' => date('Y-m-d', $when + $etaDays * 86400),
            'shipped_at' => self::time($when),
            'delivered_at' => null,
            'created_at' => self::time($when),
        ];
    }

    private function cancel(array $order, string $reason, int $when, ?int $userId): array
    {
        $this->event($order['id'], 'cancelled', $reason, $when, $userId);
        return ['status' => 'cancelled', 'stock_released' => true, 'cancelled_at' => self::time($when), 'cancel_reason' => $reason, 'updated_at' => self::time($when)] + $order;
    }

    /** One refund of a paid order. @return array{array, array} the order and payment afterwards */
    private function refund(array $order, array $payment, int $amount, int $total, string $reason, int $when): array
    {
        $isGateway = $payment['gateway'] !== 'cod';
        $this->rows['refunds'][] = [
            'order_id' => $order['id'],
            'payment_id' => $isGateway ? $payment['id'] : null,
            'refund_ref' => "{$order['order_number']}R1",
            'amount' => Money::decimal($amount),
            'reason' => $reason,
            'mode' => $isGateway ? 'gateway' : 'manual',
            'status' => 'success',
            'user_id' => $this->staff['accounts'],
            'created_at' => self::time($when),
            'updated_at' => self::time($when),
        ];
        if ($isGateway) {
            $this->event($order['id'], 'refund_started', 'Refund of ' . Money::format($amount) . ' started.', $when, $this->staff['accounts']);
        }
        $this->event($order['id'], 'refund_completed', Money::format($amount) . ' refunded.', $when, $this->staff['accounts']);
        $isFull = $amount >= $total;
        return [
            ['payment_status' => $isFull ? 'refunded' : 'partially_refunded', 'refunded_total' => Money::decimal($amount), 'updated_at' => self::time($when)] + $order,
            ($isFull ? ['status' => 'refunded', 'updated_at' => self::time($when)] : []) + $payment,
        ];
    }

    /** @param array $return [sku, qty, reason, details, how far it gets, note of the store] @return array{array, array} */
    private function returned(array $order, array $payment, array $return, array $lines, array $itemIds, int $total): array
    {
        [$sku, $qty, $reason, $details, $until] = $return;
        $key = array_search($sku, array_column($lines, 'sku'), true);
        $what = ($qty > 1 ? "$qty × " : '') . $lines[$key]['name'];
        $requested = strtotime($order['delivered_at']) + $this->dice->int(8, 30) * 3600;
        if ($requested > $this->now) {
            return [$order, $payment];
        }
        $decided = self::working($requested + $this->dice->int(2, 20) * 3600);
        $received = self::working($decided + $this->dice->int(80, 120) * 3600);
        $refunded = self::working($received + $this->dice->int(2, 20) * 3600);
        $steps = $until === 'rejected' ? ['rejected' => $decided] : ['approved' => $decided, 'received' => $received, 'refunded' => $refunded];
        $texts = ['approved' => 'Return approved: %s.', 'rejected' => 'Return not accepted: %s.', 'received' => 'We have received your return: %s.', 'refunded' => 'Return completed and refunded: %s.'];

        $status = 'requested';
        $changed = $requested;
        $this->event($order['id'], 'return_requested', "Return requested: $what.", $requested, $order['user_id']);
        foreach ($steps as $step => $when) {
            if ($when > $this->now || $status === $until || $until === 'requested') {
                break;
            }
            if ($step === 'refunded') {
                $value = ReturnService::refundValue(Money::decimal($lines[$key]['total']), $lines[$key]['qty'], $qty);
                [$order, $payment] = $this->refund($order, $payment, $value, $total, $reason, $when);
            }
            $this->event($order['id'], "return_$step", sprintf($texts[$step], $what), $when, $this->staff['orders']);
            if ($step === 'received') {
                $this->rows['order_items'][$itemIds[$key] - 1]['returned_qty'] = $qty;
                if (count($lines) === 1 && $lines[$key]['qty'] === $qty) {
                    $order = ['status' => 'returned', 'updated_at' => self::time($when)] + $order;
                    $this->event($order['id'], 'returned', null, $when, $this->staff['orders']);
                }
            }
            [$status, $changed] = [$step, $when];
        }
        $this->rows['return_requests'][] = [
            'order_id' => $order['id'],
            'order_item_id' => $itemIds[$key],
            'user_id' => $order['user_id'],
            'qty' => $qty,
            'reason' => $reason,
            'details' => $details,
            'status' => $status,
            'admin_note' => $status === 'requested' ? null : ($return[5] ?? null),
            'created_at' => self::time($requested),
            'updated_at' => self::time($changed),
        ];
        return [$order, $payment];
    }

    /** Access to the e-books of a confirmed order; it ends when the order is cancelled or fully refunded. */
    private function entitle(array $order, array $lines, array $itemIds, int $placed): void
    {
        foreach ($lines as $key => $line) {
            if ($line['type'] === 'digital') {
                $isOver = $order['status'] === 'cancelled' || $order['payment_status'] === 'refunded';
                $this->rows['digital_entitlements'][] = [
                    'user_id' => $order['user_id'],
                    'product_id' => $line['product_id'],
                    'order_id' => $order['id'],
                    'order_item_id' => $itemIds[$key],
                    'max_downloads' => Settings::get('max_downloads'),
                    'download_count' => $isOver ? 0 : $this->dice->weighted([0 => 1, 1 => 5, 2 => 3, 3 => 1, 4 => 1]),
                    'revoked_at' => $isOver ? $order['cancelled_at'] ?? $order['updated_at'] : null,
                    'created_at' => self::time($placed),
                ];
            }
        }
    }

    /** Invoice numbers follow the time of confirmation, not the order number. */
    private function numberInvoices(): void
    {
        $due = array_filter(array_column($this->rows['orders'], 'invoice_number', 'id'));
        asort($due);
        foreach ($due as $orderId => $when) {
            $this->rows['orders'][$orderId - 1]['invoice_number'] = Counter::invoiceNumber((new DateTimeImmutable())->setTimestamp($when));
        }
    }

    private function event(int $orderId, string $status, ?string $message, int $when, ?int $userId = null): void
    {
        $this->rows['order_events'][] = ['order_id' => $orderId, 'status' => $status, 'message' => $message, 'user_id' => $userId, 'created_at' => self::time($when)];
    }

    private static function time(int $timestamp): string
    {
        return date('Y-m-d H:i:s', $timestamp);
    }
}
