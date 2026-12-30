<?php
declare(strict_types=1);

use Gimt\Core\App;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Support\Auth;

/** Test data for the catalogue half of the admin API. */
final class Shop
{
    private static ?int $n = null;

    /** Starts at random so that the contract check can run again on the same data. */
    private static function next(): int
    {
        return self::$n = (self::$n ?? random_int(1_000_000, 90_000_000)) + 1;
    }

    /** A signed-in member of staff. */
    public static function staff(string $role = 'super_admin'): Browser
    {
        $n = self::next();
        $id = Db::insert('users', ['name' => "Staff $n", 'email' => "staff$n@cat.test", 'password_hash' => '!', 'role' => $role]);
        $token = Auth::newToken();
        Db::insert('sessions', ['token_hash' => hash('sha256', $token), 'scope' => Auth::ADMIN, 'user_id' => $id, 'expires_at' => date('Y-m-d H:i:s', time() + 3600)]);
        $browser = new Browser();
        $browser->cookies['gimt_admin'] = $token;
        return $browser;
    }

    public static function customer(string $createdAt = '2020-01-01 10:00:00'): int
    {
        $n = self::next();
        return Db::insert('users', ['name' => "Customer $n", 'email' => "customer$n@cat.test", 'phone' => '9876543210', 'password_hash' => '!', 'created_at' => $createdAt]);
    }

    public static function category(string $slug, ?int $parentId = null, string $name = ''): int
    {
        return Db::insert('categories', ['slug' => $slug, 'name' => $name ?: ucfirst(strtr($slug, '-', ' ')), 'parent_id' => $parentId, 'sort_order' => self::next()]);
    }

    /**
     * An order as checkout writes it.
     *
     * @param list<array{?int, string, int}> $lines [product id, line total, qty]
     */
    public static function order(array $lines, string $placedAt, array $values = [], string $shipping = '0.00'): int
    {
        $n = self::next();
        $id = Db::insert('orders', $values + [
            'order_number' => "CAT$n", 'user_id' => self::customer(), 'payment_method' => 'cod', 'status' => 'placed', 'item_count' => array_sum(array_column($lines, 2)),
            'shipping_total' => $shipping, 'grand_total' => bcadd($shipping, array_reduce($lines, static fn (string $sum, array $l): string => bcadd($sum, $l[1], 2), '0'), 2),
            'contact_name' => "Buyer $n", 'contact_email' => "buyer$n@cat.test", 'contact_phone' => '9876500000', 'ship_city' => 'Hisar', 'placed_at' => $placedAt, 'created_at' => $placedAt,
        ]);
        foreach ($lines as [$productId, $total, $qty]) {
            Db::insert('order_items', ['order_id' => $id, 'product_id' => $productId, 'name' => 'Line', 'mrp' => $total, 'price' => $total, 'qty' => $qty, 'line_total' => $total]);
        }
        return $id;
    }

    /** AdminProductInput for a plain book. */
    public static function product(int $categoryId, array $values = []): array
    {
        $n = self::next();
        return $values + [
            'type' => 'physical', 'is_book' => false, 'is_combo' => false, 'sku' => "SKU-$n", 'name' => "Product $n", 'slug' => '', 'subtitle' => null, 'short_description' => null,
            'description' => null, 'highlights' => [], 'category_id' => $categoryId, 'brand_id' => null, 'vendor_id' => null, 'mrp' => 300, 'price' => 250.5, 'cost_price' => 150,
            'gst_rate' => 12, 'hsn_code' => '4901', 'stock_qty' => 20, 'low_stock_threshold' => 5, 'max_per_order' => 10, 'weight_grams' => 300, 'image' => null, 'images' => [],
            'specs' => [], 'status' => 'active', 'is_featured' => false, 'is_bestseller' => false, 'is_trending' => false, 'is_new' => true, 'is_returnable' => true, 'book' => null,
            'author_ids' => [], 'term_ids' => [], 'bundle_items' => [], 'seo_title' => null, 'seo_description' => null,
        ];
    }

    /** Sends a multipart form with one file. @return array{status: int, data: mixed, error: mixed} */
    public static function upload(Browser $browser, string $path, string $filename, string $contents, array $form = []): array
    {
        $temporary = tempnam(sys_get_temp_dir(), 'cat');
        file_put_contents($temporary, $contents);
        $files = ['file' => ['name' => $filename, 'type' => '', 'tmp_name' => $temporary, 'error' => UPLOAD_ERR_OK, 'size' => strlen($contents)]];
        $response = App::handle(new Request('POST', "/api/v1$path", [], $form, ['x-gimt-client' => 'web'], $browser->cookies, $files));
        @unlink($temporary);
        $json = json_decode($response->content(), true);
        return ['status' => $response->status, 'data' => $json['data'] ?? null, 'error' => $json['error'] ?? null];
    }

    /** A streamed answer can only be read once, so this does not go through Browser::send(). */
    public static function download(Browser $browser, string $path): string
    {
        parse_str((string) parse_url($path, PHP_URL_QUERY), $query);
        return App::handle(new Request('GET', '/api/v1' . strtok($path, '?'), $query, null, [], $browser->cookies))->content();
    }

    /** makeProduct() without its throw-away category. */
    public static function existing(array $values): int
    {
        $id = makeProduct($values);
        Db::delete('categories', ['slug' => 'test-category']);
        return $id;
    }

    public static function stock(int $productId): int
    {
        return Db::value('SELECT stock_qty FROM products WHERE id = ?', [$productId]);
    }
}
