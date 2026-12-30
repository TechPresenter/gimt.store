<?php
declare(strict_types=1);

use Gimt\Core\App;
use Gimt\Core\Db;
use Gimt\Core\FileCache;
use Gimt\Core\Request;
use Gimt\Support\Auth;
use Gimt\Support\CategoryTree;
use Gimt\Support\Money;
use Gimt\Support\Settings;

/** Switches without the panel: ['wishlist' => false, 'filters' => 'desktop'] */
function features(array $switches): void
{
    foreach ($switches as $key => $value) {
        Db::exec('REPLACE INTO feature_switches (feature_key, is_on, devices) VALUES (?, ?, ?)', [$key, $value !== false, is_string($value) ? $value : 'all']);
    }
    Settings::flush();
    CategoryTree::flush();
    FileCache::flush('content');
}

/** A user with a running session, without the cost of hashing a password. */
function signIn(string $role, string $scope = Auth::ADMIN, array $values = []): Browser
{
    static $n = 0;
    $n++;
    $id = Db::insert('users', $values + ['name' => ucfirst($role) . " $n", 'email' => "$role-$n@ops.test", 'phone' => '9876543210', 'password_hash' => '!', 'role' => $role]);
    $browser = new Browser();
    $browser->cookies[$scope === Auth::ADMIN ? 'gimt_admin' : 'gimt_session'] = startSession($id, $scope);
    return $browser;
}

function startSession(int $userId, string $scope): string
{
    $token = Auth::newToken();
    Db::insert('sessions', ['token_hash' => hash('sha256', $token), 'scope' => $scope, 'user_id' => $userId, 'expires_at' => date('Y-m-d H:i:s', time() + 3600)]);
    return $token;
}

function userOf(Browser $browser): int
{
    return Db::value('SELECT user_id FROM sessions WHERE token_hash = ?', [hash('sha256', $browser->cookies['gimt_admin'] ?? $browser->cookies['gimt_session'])]);
}

/**
 * An order as checkout writes it. Lines: [product id, price, qty, gst rate, hsn, cost price or null, coupon share].
 *
 * @param list<array{int, string, int, string, ?string, ?string, string}> $lines
 */
function makeOrder(int $userId, array $lines, array $values = [], string $shipping = '0'): int
{
    static $n = 0;
    $n++;
    $items = [];
    $sum = ['subtotal' => 0, 'coupon_discount' => 0, 'tax_total' => 0];
    foreach ($lines as [$productId, $price, $qty, $rate, $hsn, $cost, $discount]) {
        $gross = Money::paise($price) * $qty;
        $total = $gross - Money::paise($discount);
        $tax = Money::splitGst($total, $rate)['tax'];
        $product = Db::one('SELECT type, name, sku FROM products WHERE id = ?', [$productId]);
        $items[] = $product + [
            'product_id' => $productId, 'mrp' => $price, 'price' => $price, 'cost_price' => $cost, 'qty' => $qty, 'discount' => $discount,
            'gst_rate' => $rate, 'hsn_code' => $hsn, 'tax_amount' => Money::decimal($tax), 'line_total' => Money::decimal($total),
        ];
        $sum['subtotal'] += $gross;
        $sum['coupon_discount'] += Money::paise($discount);
        $sum['tax_total'] += $tax;
    }
    $grand = $sum['subtotal'] - $sum['coupon_discount'] + Money::paise($shipping);
    $id = Db::insert('orders', $values + array_map(Money::decimal(...), $sum) + [
        'order_number' => "OPS$n", 'user_id' => $userId, 'status' => 'placed', 'payment_method' => 'cod', 'item_count' => array_sum(array_column($lines, 2)),
        'shipping_total' => $shipping, 'grand_total' => Money::decimal($grand), 'contact_name' => "Buyer $n", 'contact_email' => "buyer$n@ops.test", 'contact_phone' => '9876500000',
        'ship_line1' => '1 Main Road', 'ship_city' => 'Hisar', 'ship_state' => 'Haryana', 'ship_pincode' => '125001', 'placed_at' => date('Y-m-d H:i:s'),
    ]);
    foreach ($items as $item) {
        Db::insert('order_items', ['order_id' => $id] + $item);
    }
    return $id;
}

/** Sum of rupee amounts from JSON, in paise. */
function sumPaise(array $rows, string ...$columns): int
{
    $sum = 0;
    foreach ($rows as $row) {
        foreach ($columns as $column) {
            $sum += Money::paise($row[$column]);
        }
    }
    return $sum;
}

/** @return list<array<string, string>> rows of a CSV download, keyed by its header */
function csvRows(Browser $browser, string $path): array
{
    parse_str((string) parse_url($path, PHP_URL_QUERY), $query);
    $response = App::handle(new Request('GET', '/api/v1' . strtok($path, '?'), $query, cookies: $browser->cookies));
    same('text/csv; charset=utf-8', $response->getHeader('Content-Type'));
    $text = $response->content();
    check(str_starts_with($text, "\xEF\xBB\xBF"), 'the file starts with a byte order mark');
    $lines = array_map(static fn (string $line): array => str_getcsv($line, escape: ''), explode("\r\n", rtrim(substr($text, 3), "\r\n")));
    $header = array_shift($lines);
    return array_map(static fn (array $line): array => array_combine($header, $line), $lines);
}
