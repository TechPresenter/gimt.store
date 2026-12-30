<?php
declare(strict_types=1);

namespace Gimt\Store\Cart;

use Gimt\Core\ApiException;
use Gimt\Core\Cookies;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Store\Checkout\Quote;
use Gimt\Store\Library\PaidFiles;
use Gimt\Support\Auth;
use Gimt\Support\Money;
use Gimt\Support\Pricing;
use Gimt\Support\ProductCards;

/**
 * One cart per customer, or per gimt_cart cookie for guests. Writers lock the cart row first,
 * so parallel clicks and a running checkout never see half a change.
 */
final class CartService
{
    private const COOKIE = 'gimt_cart';
    private const TTL = 60 * 86400;
    private const MAX_LINES = 100;

    // ── Finding the cart ────────────────────────────────────

    /** The visitor's cart row, or null when nothing was ever added. */
    public static function find(Request $request): ?array
    {
        $user = self::customer($request);
        if ($user !== null) {
            return self::ofUser($user['id']);
        }
        $token = self::token($request);
        return $token === null ? null : Db::one('SELECT * FROM carts WHERE token_hash = ?', [hash('sha256', $token)]);
    }

    public static function ofUser(int $userId, bool $lock = false): ?array
    {
        return Db::one('SELECT * FROM carts WHERE user_id = ?' . ($lock ? ' FOR UPDATE' : ''), [$userId]);
    }

    /** The visitor's cart, created when missing. Guests get the cookie renewed. */
    private static function open(Request $request): array
    {
        $user = self::customer($request);
        if ($user !== null) {
            return self::openForUser($user['id']);
        }
        $cart = self::find($request);
        $token = $cart === null ? Auth::newToken() : self::token($request);
        Cookies::set(self::COOKIE, $token, self::TTL);
        return $cart ?? Db::one('SELECT * FROM carts WHERE id = ?', [Db::insert('carts', ['token_hash' => hash('sha256', $token)])]);
    }

    private static function openForUser(int $userId): array
    {
        $cart = self::ofUser($userId);
        if ($cart === null) {
            Db::exec('INSERT IGNORE INTO carts (user_id) VALUES (?)', [$userId]);
            $cart = self::ofUser($userId);
        }
        return $cart;
    }

    // ── Reading ─────────────────────────────────────────────

    /**
     * Cart lines with current product data; prices in paise. "issue" says why a line cannot be ordered as it is.
     * "unpaid_order" is an order of the same customer that waits for payment and already contains the product;
     * "is_held" says that this order is what makes the stock too small.
     *
     * @return list<array>
     */
    public static function lines(int $cartId): array
    {
        $rows = Db::all(
            'SELECT ci.id, ci.qty, p.id AS product_id, p.type, p.name, p.slug, p.sku, p.image, p.hsn_code, p.cost_price, p.gst_rate, p.weight_grams,
                    p.stock_qty, p.max_per_order, p.category_id, p.mrp, ' . Pricing::PRICE . ' AS price, pb.isbn13, (' . ProductCards::VISIBLE . ') AS is_visible,
                    ' . PaidFiles::READY . " AS is_ready,
                    (SELECT o.order_number FROM orders o JOIN order_items oi ON oi.order_id = o.id
                     WHERE o.user_id = ca.user_id AND o.status = 'pending_payment' AND oi.product_id = p.id ORDER BY o.id DESC LIMIT 1) AS unpaid_order,
                    EXISTS (SELECT 1 FROM digital_entitlements de WHERE de.user_id = ca.user_id AND de.product_id = p.id AND de.revoked_at IS NULL) AS in_library
             FROM cart_items ci JOIN carts ca ON ca.id = ci.cart_id JOIN products p ON p.id = ci.product_id JOIN categories c ON c.id = p.category_id
             LEFT JOIN product_books pb ON pb.product_id = p.id " . Pricing::DEALS . '
             WHERE ci.cart_id = ? ORDER BY ci.id',
            [$cartId],
        );
        return array_map(static function (array $row): array {
            $row['price'] = Money::paise($row['price']);
            $row['mrp'] = max(Money::paise($row['mrp']), $row['price']);
            $row['is_held'] = $row['unpaid_order'] !== null && $row['type'] === 'physical' && $row['qty'] > $row['stock_qty'];
            $row['issue'] = self::issue($row, $row['qty']);
            return $row;
        }, $rows);
    }

    /** Cart in api.ts; $quote is passed when checkout has already priced it. */
    public static function show(?array $cart, ?int $userId, ?Quote $quote = null): array
    {
        $quote ??= Quote::build($cart === null ? [] : self::lines($cart['id']), $cart['coupon_code'] ?? null, $userId);
        $cards = array_column(ProductCards::byIds(array_column($quote->lines, 'product_id'), visibleOnly: false), null, 'id');
        return [
            'items' => array_map(static fn (array $line): array => [
                'id' => $line['id'],
                'product' => $cards[$line['product_id']],
                'qty' => $line['qty'],
                'line_mrp' => Money::rupees($line['mrp'] * $line['qty']),
                'line_total' => Money::rupees($line['gross']),
                'issue' => $line['issue'],
                'unpaid_order' => $line['unpaid_order'],
                'in_library' => (bool) $line['in_library'],
            ], $quote->lines),
            'coupon' => $quote->coupon === null ? null : [
                'code' => $quote->coupon['code'],
                'title' => $quote->coupon['title'],
                'discount' => Money::rupees($quote->totals['coupon_discount']),
            ],
            'coupon_message' => $quote->couponMessage,
            'has_physical' => $quote->hasPhysical,
            'has_digital' => $quote->hasDigital,
            'totals' => $quote->totalsForApi(),
        ];
    }

    // ── Writing ─────────────────────────────────────────────

    /**
     * Adds to the quantities already in the cart, all or nothing.
     *
     * @param array<int, int> $quantities product id => qty
     */
    public static function add(Request $request, array $quantities): void
    {
        $cart = self::open($request);
        Db::tx(static function () use ($cart, $quantities): void {
            $current = self::lockItems($cart['id']);
            $products = self::products(array_keys($quantities));
            foreach ($quantities as $productId => $qty) {
                $product = $products[$productId] ?? throw ApiException::notFound('This product is no longer available.');
                $has = $current[$productId] ?? 0;
                // One licence is all a customer needs: adding an e-book again changes nothing.
                self::put($cart['id'], $product, $product['type'] === 'digital' ? 1 : $has + $qty);
            }
            if (count($current + $quantities) > self::MAX_LINES) {
                throw ApiException::conflict('Your cart is full. Please order these products first, or remove some.');
            }
        });
    }

    /**
     * Adds whatever is still for sale, in the quantity that is possible. Returns false when nothing could be added.
     *
     * @param bool $onTop false = quantities already in the cart count, so nothing is doubled
     */
    public static function addAvailable(Request $request, array $quantities, bool $onTop = true): bool
    {
        $cart = self::open($request);
        return Db::tx(static fn (): bool => self::merge($cart['id'], $quantities, $onTop));
    }

    public static function setQty(Request $request, int $itemId, int $qty): void
    {
        $cart = self::find($request) ?? throw self::itemMissing();
        Db::tx(static function () use ($cart, $itemId, $qty): void {
            self::lockItems($cart['id']);
            $productId = Db::value('SELECT product_id FROM cart_items WHERE id = ? AND cart_id = ?', [$itemId, $cart['id']]) ?? throw self::itemMissing();
            if ($qty === 0) {
                Db::delete('cart_items', ['id' => $itemId]);
                return;
            }
            self::put($cart['id'], self::products([$productId])[$productId], $qty);
        });
    }

    /** Removing a line that is already gone is fine: the shopper may have clicked twice. */
    public static function remove(Request $request, int $itemId): void
    {
        $cart = self::find($request);
        if ($cart !== null) {
            Db::delete('cart_items', ['id' => $itemId, 'cart_id' => $cart['id']]);
        }
    }

    public static function setCoupon(int $cartId, ?string $code): void
    {
        Db::update('carts', ['coupon_code' => $code], ['id' => $cartId]);
    }

    /** Moves a guest cart into the customer's own cart after login. Quantities add up, limited to what can be bought. */
    public static function mergeGuest(int $userId, ?string $token): void
    {
        $guest = $token === null ? null : Db::one('SELECT id FROM carts WHERE token_hash = ?', [hash('sha256', $token)]);
        if ($guest === null) {
            return;
        }
        $own = self::openForUser($userId);
        Db::tx(static function () use ($guest, $own): void {
            // In id order, so that two logins at once cannot deadlock.
            $carts = array_column(Db::all('SELECT * FROM carts WHERE id IN (?, ?) ORDER BY id FOR UPDATE', [$guest['id'], $own['id']]), null, 'id');
            if (!isset($carts[$guest['id']])) {
                return;
            }
            self::merge($own['id'], Db::pairs('SELECT product_id, qty FROM cart_items WHERE cart_id = ? ORDER BY id', [$guest['id']]));
            self::setCoupon($own['id'], $carts[$own['id']]['coupon_code'] ?? $carts[$guest['id']]['coupon_code']);
            Db::delete('carts', ['id' => $guest['id']]);
        });
        Cookies::forget(self::COOKIE);
    }

    /** Takes ordered products out of the cart; anything added since the order was placed stays. */
    public static function removeOrdered(int $userId, array $quantities, ?string $couponCode): void
    {
        $cart = self::ofUser($userId, lock: true);
        if ($cart === null) {
            return;
        }
        foreach ($quantities as $productId => $qty) {
            Db::exec('DELETE FROM cart_items WHERE cart_id = ? AND product_id = ? AND qty <= ?', [$cart['id'], $productId, $qty]);
            Db::exec('UPDATE cart_items SET qty = qty - ? WHERE cart_id = ? AND product_id = ? AND qty > ?', [$qty, $cart['id'], $productId, $qty]);
        }
        if ($couponCode !== null && $cart['coupon_code'] === $couponCode) {
            self::setCoupon($cart['id'], null);
        }
    }

    // ── Internals ───────────────────────────────────────────

    /** The signed-in customer, or null for a guest. A browser that still believes it is signed in must not be shown an empty guest cart. */
    private static function customer(Request $request): ?array
    {
        $user = Auth::user($request);
        if ($user === null && $request->header('x-gimt-signed-in') !== null) {
            throw ApiException::unauthenticated('You have been signed out. Please sign in again to see your cart.');
        }
        return $user;
    }

    /** A cookie set earlier in this request counts too. */
    private static function token(Request $request): ?string
    {
        return Cookies::queued(self::COOKIE) ?? $request->cookie(self::COOKIE) ?: null;
    }

    /** @return array<int, int> product id => qty */
    private static function lockItems(int $cartId): array
    {
        Db::value('SELECT id FROM carts WHERE id = ? FOR UPDATE', [$cartId]);
        return Db::pairs('SELECT product_id, qty FROM cart_items WHERE cart_id = ?', [$cartId]);
    }

    /** @param array<int, int> $quantities product id => qty */
    private static function merge(int $cartId, array $quantities, bool $onTop = true): bool
    {
        $current = self::lockItems($cartId);
        $products = self::products(array_keys($quantities));
        $added = false;
        foreach ($quantities as $productId => $qty) {
            $product = $products[$productId] ?? null;
            if ($product === null || !$product['is_visible'] || !$product['is_ready'] || (count($current) >= self::MAX_LINES && !isset($current[$productId]))) {
                continue;
            }
            $has = $current[$productId] ?? 0;
            $qty = min($onTop ? $has + $qty : max($has, $qty), $product['type'] === 'digital' ? 1 : min($product['max_per_order'], $product['stock_qty']));
            if ($qty > $has) {
                self::write($cartId, $productId, $qty);
                $current[$productId] = $qty;
            }
            $added = $added || $qty > 0;
        }
        return $added;
    }

    private static function put(int $cartId, array $product, int $qty): void
    {
        $issue = self::issue($product, $qty);
        if ($issue !== null) {
            $isLimit = $product['is_visible'] && $product['is_ready'] && $product['stock_qty'] >= $qty;
            throw $isLimit ? ApiException::validation(['qty' => "$issue."], "$issue of {$product['name']}.") : ApiException::outOfStock("{$product['name']}: " . lcfirst($issue) . '.');
        }
        self::write($cartId, $product['id'], $qty);
    }

    private static function write(int $cartId, int $productId, int $qty): void
    {
        Db::exec('INSERT INTO cart_items (cart_id, product_id, qty) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE qty = ?', [$cartId, $productId, $qty, $qty]);
    }

    /** @return array<int, array> by id */
    private static function products(array $ids): array
    {
        return array_column(Db::all(
            'SELECT p.id, p.type, p.name, p.stock_qty, p.max_per_order, (' . ProductCards::VISIBLE . ') AS is_visible, ' . PaidFiles::READY . ' AS is_ready
             FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id IN (' . Db::in($ids) . ')',
            $ids,
        ), null, 'id');
    }

    private static function issue(array $product, int $qty): ?string
    {
        $digital = $product['type'] === 'digital';
        $max = $digital ? 1 : $product['max_per_order'];
        return match (true) {
            !$product['is_visible'] => 'No longer available',
            !$product['is_ready'] => 'Not available yet',
            $product['is_held'] ?? false => "Reserved by your unpaid order {$product['unpaid_order']}",
            !$digital && $product['stock_qty'] <= 0 => 'Out of stock',
            !$digital && $qty > $product['stock_qty'] => "Only {$product['stock_qty']} left",
            $qty > $max => "You can buy up to $max",
            default => null,
        };
    }

    private static function itemMissing(): ApiException
    {
        return ApiException::notFound('This product is no longer in your cart.');
    }
}
