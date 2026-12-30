<?php
declare(strict_types=1);

namespace Gimt\Seed;

use Gimt\Core\Db;
use Gimt\Support\Counter;
use Gimt\Support\Money;
use Gimt\Support\Search\Search;

/** Messages, quotations, newsletter, wishlists, carts, searches and the bell menu of the admin panel. */
final class Enquiries
{
    private const LOW_STOCK_ALERTS = 3;

    public static function run(): string
    {
        $dice = new Dice(77);
        $data = Data::load('content/activity');
        $customers = array_column(Db::all("SELECT id, name, email, phone, created_at FROM users WHERE role = 'customer' ORDER BY id"), null, 'name');
        self::messages($data['messages'], $customers);
        self::quotes($data['quotes'], $customers);
        self::subscribers($data['subscribers'], $customers, $dice);
        self::shortlists($customers, $dice);
        self::searches($data['searches'], $dice);
        $alerts = self::notifications();
        return count($data['messages']) . ' messages, ' . count($data['quotes']) . ' quotations, ' . count($data['searches']) . " searches, $alerts notifications";
    }

    private static function messages(array $messages, array $customers): void
    {
        $rows = [];
        foreach ($messages as [$name, $subject, $message, $status, $note, $daysAgo, $aboutOrder]) {
            $customer = $customers[$name];
            $rows[] = [
                'name' => $name,
                'email' => $customer['email'],
                'phone' => $customer['phone'],
                'subject' => $subject,
                'message' => $message,
                'order_number' => $aboutOrder ? Db::value('SELECT order_number FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 1', [$customer['id']]) : null,
                'status' => $status,
                'admin_note' => $note,
                'created_at' => self::daysAgo($daysAgo, 660 + 7 * count($rows)),
            ];
        }
        Db::insertMany('contact_messages', array_reverse($rows));
    }

    private static function quotes(array $quotes, array $customers): void
    {
        $products = array_column(Db::all('SELECT id, sku, name FROM products'), null, 'sku');
        usort($quotes, static fn (array $a, array $b): int => $b['days'] <=> $a['days']);
        foreach ($quotes as $index => $quote) {
            $customer = $customers[$quote['customer'] ?? ''] ?? null;
            $items = array_map(static fn (array $item): array => [
                'product_id' => $products[$item[0] ?? '']['id'] ?? null,
                'description' => $item[1] ?? $products[$item[0]]['name'],
                'qty' => $item[2],
                'quoted_price' => $item[3],
            ], $quote['items']);
            $amount = array_sum(array_map(static fn (array $item): int => $item['qty'] * Money::paise($item['quoted_price']), $items));
            $quoteId = Db::insert('bulk_quotes', [
                'quote_number' => Counter::quoteNumber(),
                'kind' => $quote['kind'],
                'user_id' => $customer['id'] ?? null,
                'institution_name' => $quote['institution'],
                'institution_type' => $quote['type'],
                'contact_name' => $quote['contact'],
                'designation' => $quote['designation'],
                'email' => $customer['email'] ?? 'office' . ($index + 1) . '@example.com',
                'phone' => $customer['phone'] ?? sprintf('90000%05d', 301 + $index),
                'city' => $quote['city'],
                'state' => $quote['state'],
                'pincode' => $quote['pincode'],
                'requirement' => $quote['requirement'],
                'estimated_qty' => $quote['qty'],
                'budget' => $quote['budget'],
                'needed_by' => $quote['needed'] === null ? null : date('Y-m-d', strtotime("today {$quote['needed']} days")),
                'status' => $quote['status'],
                'quoted_amount' => $amount > 0 ? Money::decimal($amount) : null,
                'quote_message' => $quote['message'] ?? null,
                'quote_valid_until' => $amount > 0 ? date('Y-m-d', strtotime('today ' . (15 - $quote['days']) . ' days')) : null,
                'admin_note' => $quote['note'] ?? null,
                'created_at' => self::daysAgo($quote['days'], 690 + 11 * $index),
            ]);
            if ($items !== []) {
                Db::insertMany('bulk_quote_items', array_map(static fn (array $item): array => ['quote_id' => $quoteId] + $item, $items));
            }
        }
    }

    private static function subscribers(array $names, array $customers, Dice $dice): void
    {
        $rows = [];
        $add = static function (string $email, string $source, string $when, bool $left) use (&$rows): void {
            $rows[] = ['email' => $email, 'status' => $left ? 'unsubscribed' : 'subscribed', 'unsubscribe_token' => bin2hex(random_bytes(20)), 'source' => $source, 'created_at' => $when];
        };
        foreach ($names as $index => $name) {
            $add("$name@example.com", $index % 4 === 0 ? 'blog' : 'footer', self::daysAgo($dice->int(1, 58), $dice->int(540, 1260)), $index % 9 === 8);
        }
        foreach (array_filter($customers, static fn (array $c): bool => $c['name'] !== 'Ananya Verma') as $customer) {
            if ($dice->chance(30)) {
                $add($customer['email'], 'register', $customer['created_at'], false);
            }
        }
        usort($rows, static fn (array $a, array $b): int => $a['created_at'] <=> $b['created_at']);
        Db::insertMany('newsletter_subscribers', $rows);
    }

    /** Wishlists of some customers and a few carts that were left behind. */
    private static function shortlists(array $customers, Dice $dice): void
    {
        $popular = Db::column("SELECT id FROM products WHERE type = 'digital' OR stock_qty > 20 ORDER BY sold_count DESC LIMIT 120");
        $wishes = [];
        foreach ($customers as $customer) {
            $isDemo = $customer['email'] === Accounts::DEMO_EMAIL;
            foreach ($dice->some($popular, $isDemo ? 5 : max(0, $dice->int(-2, 4))) as $productId) {
                $wishes[] = ['user_id' => $customer['id'], 'product_id' => $productId, 'created_at' => self::daysAgo($dice->int(1, 5), $dice->int(540, 1260))];
            }
        }
        Db::insertMany('wishlists', $wishes);

        $demo = array_filter($customers, static fn (array $c): bool => $c['email'] === Accounts::DEMO_EMAIL);
        foreach ([...$demo, ...$dice->some(array_diff_key($customers, $demo), 6)] as $customer) {
            $cartId = Db::insert('carts', ['user_id' => $customer['id'], 'updated_at' => self::daysAgo(1, 1200)]);
            Db::insertMany('cart_items', array_map(static fn (int $id): array => ['cart_id' => $cartId, 'product_id' => $id, 'qty' => 1], $dice->some($popular, $dice->int(2, 3))));
        }
    }

    /** The number of results comes from the real search, so the report of searches without results is true. */
    private static function searches(array $terms, Dice $dice): void
    {
        $driver = Search::driver();
        $rows = [];
        foreach ($terms as $term => $hits) {
            $rows[] = ['term' => $term, 'hits' => $hits, 'last_results' => count($driver->search((string) $term)->ids), 'last_searched_at' => date('Y-m-d H:i:s', time() - $dice->int(600, 4 * 86400))];
        }
        Db::insertMany('search_queries', $rows);
    }

    /** Unread: what needs attention today. Read: older orders. */
    private static function notifications(): int
    {
        $rows = [];
        $add = static function (string $type, string $title, ?string $body, string $link, string $when, bool $isRead = false) use (&$rows): void {
            $rows[] = ['type' => $type, 'title' => mb_substr($title, 0, 160), 'body' => $body, 'link' => $link, 'read_at' => $isRead ? $when : null, 'created_at' => $when];
        };
        foreach (Db::all("SELECT id, order_number, grand_total, payment_method, ship_city, placed_at FROM orders WHERE placed_at >= CURDATE() - INTERVAL 2 DAY") as $order) {
            $body = implode(' · ', array_filter([Money::format(Money::paise($order['grand_total'])), $order['payment_method'] === 'cod' ? 'Cash on delivery' : 'Paid online', $order['ship_city']]));
            $add('order', "New order {$order['order_number']}", $body, "/admin/orders/{$order['id']}", $order['placed_at'], $order['placed_at'] < date('Y-m-d'));
        }
        foreach (Db::all("SELECT o.id, o.order_number, e.message, e.created_at FROM orders o JOIN order_events e ON e.order_id = o.id AND e.status = 'refund_due' WHERE o.status = 'cancelled' AND o.payment_status = 'paid'") as $order) {
            $add('order', "Refund needed for {$order['order_number']}", $order['message'], "/admin/orders/{$order['id']}", $order['created_at']);
        }
        foreach (Db::all("SELECT o.order_number, i.name, r.qty, r.reason, r.created_at FROM return_requests r JOIN orders o ON o.id = r.order_id JOIN order_items i ON i.id = r.order_item_id WHERE r.status = 'requested'") as $return) {
            $what = ($return['qty'] > 1 ? "{$return['qty']} × " : '') . $return['name'];
            $add('return', "Return request for {$return['order_number']}", "$what · {$return['reason']}", "/admin/returns?q={$return['order_number']}", $return['created_at']);
        }
        $lastSale = "(SELECT MAX(m.created_at) FROM stock_movements m WHERE m.product_id = p.id AND m.type = 'sale')";
        foreach (Db::all("SELECT p.sku, p.name, p.stock_qty, $lastSale AS sold_at FROM products p WHERE p.type = 'physical' AND p.stock_qty <= p.low_stock_threshold HAVING sold_at IS NOT NULL ORDER BY sold_at DESC LIMIT " . self::LOW_STOCK_ALERTS) as $product) {
            $isOut = $product['stock_qty'] === 0;
            $add('low_stock', ($isOut ? 'Out of stock' : 'Low stock') . ": {$product['name']}", $isOut ? null : "Only {$product['stock_qty']} left.", '/admin/inventory?q=' . rawurlencode($product['sku']), $product['sold_at'], isRead: true);
        }
        foreach (Db::all("SELECT id, institution_name, city, quote_number, created_at, status FROM bulk_quotes WHERE created_at >= CURDATE() - INTERVAL 7 DAY") as $quote) {
            $add('bulk_quote', "Quote request {$quote['quote_number']}", "{$quote['institution_name']} · {$quote['city']}", "/admin/bulk-orders/{$quote['id']}", $quote['created_at'], $quote['status'] !== 'new');
        }
        foreach (Db::all("SELECT r.rating, r.created_at, p.name, r.author_name FROM reviews r JOIN products p ON p.id = r.product_id WHERE r.status = 'pending' ORDER BY r.created_at DESC LIMIT 2") as $review) {
            $add('review', "New {$review['rating']}-star review", "{$review['name']} · {$review['author_name']}", '/admin/reviews?status=pending', $review['created_at']);
        }
        foreach (Db::all("SELECT name, subject, created_at FROM contact_messages WHERE status = 'new' ORDER BY created_at DESC LIMIT 2") as $message) {
            $add('contact', "New message from {$message['name']}", $message['subject'], '/admin/messages', $message['created_at']);
        }
        usort($rows, static fn (array $a, array $b): int => $a['created_at'] <=> $b['created_at']);
        Db::insertMany('notifications', $rows);
        return count($rows);
    }

    /** $minute of the day, but never later than now. */
    private static function daysAgo(int $days, int $minute): string
    {
        return date('Y-m-d H:i:s', min(strtotime("today -$days days") + $minute * 60, time() - 60));
    }
}
