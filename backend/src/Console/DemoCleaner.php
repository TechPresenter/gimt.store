<?php
declare(strict_types=1);

namespace Gimt\Console;

use Gimt\Core\Db;
use Gimt\Support\CategoryTree;
use Gimt\Support\Search\SearchIndexer;
use Gimt\Support\Uploads;

/** Removes seeded demo data before launch without touching anything real. */
final class DemoCleaner
{
    /** Seeded tables without an is_demo column, in the order they can be deleted. demo_rows lists their demo rows. */
    private const LISTED = ['vendor_payouts', 'purchases', 'vendors', 'expenses', 'bulk_quotes', 'contact_messages', 'newsletter_subscribers', 'notifications', 'search_queries'];

    /** The highest id of each listed table, for mark(). @return array<string, int> */
    public static function lastIds(): array
    {
        return array_combine(self::LISTED, array_map(static fn (string $table): int => Db::value("SELECT MAX(id) FROM $table") ?? 0, self::LISTED));
    }

    /** Remembers every row added since lastIds() as demo data. @param array<string, int> $lastIds */
    public static function mark(array $lastIds): void
    {
        foreach ($lastIds as $table => $id) {
            Db::exec("INSERT IGNORE INTO demo_rows (table_name, row_id) SELECT '$table', id FROM $table WHERE id > ?", [$id]);
        }
    }

    /** @return array<string, int> what would be removed */
    public static function counts(): array
    {
        $counts = [];
        foreach (self::LISTED as $table) {
            $counts[$table] = Db::value("SELECT COUNT(*) FROM $table WHERE id IN (SELECT row_id FROM demo_rows WHERE table_name = ?)", [$table]);
        }
        foreach (['orders', 'reviews', 'users', 'products'] as $table) {
            $counts[$table] = Db::value("SELECT COUNT(*) FROM $table WHERE is_demo = 1");
        }
        $counts['ratings'] = Db::value('SELECT COUNT(*) FROM products WHERE rating_is_demo = 1');
        return $counts;
    }

    /**
     * Demo users with real orders, demo vendors with real purchases or payouts, and demo products in real orders or
     * purchases are kept; those products are archived. Categories, brands, authors, pages, FAQs, blog posts, the design,
     * coupons and settings are starter content for the owner to edit, so they stay.
     *
     * @return array<string, int> rows removed (archived, kept for the exceptions)
     */
    public static function run(): array
    {
        $files = Db::column('SELECT df.storage_path FROM digital_files df JOIN products p ON p.id = df.product_id WHERE p.is_demo = 1');
        $removed = [];
        $result = Db::tx(static function () use (&$removed): array {
            $orderIds = Db::column('SELECT id FROM orders WHERE is_demo = 1');
            foreach (array_chunk($orderIds, 500) as $ids) {
                Db::delete('notifications', ['link' => array_map(static fn (int $id): string => "/admin/orders/$id", $ids)]);
            }
            $counts = [
                'orders' => Db::exec('DELETE FROM orders WHERE is_demo = 1'),
                'reviews' => Db::exec('DELETE FROM reviews WHERE is_demo = 1'),
            ];
            foreach (self::LISTED as $table) {
                $inUse = $table === 'vendors' ? ' AND NOT EXISTS (SELECT 1 FROM purchases p WHERE p.vendor_id = vendors.id) AND NOT EXISTS (SELECT 1 FROM vendor_payouts v WHERE v.vendor_id = vendors.id)' : '';
                $counts[$table] = Db::exec("DELETE FROM $table WHERE id IN (SELECT row_id FROM demo_rows WHERE table_name = ?)$inUse", [$table]);
            }
            Db::exec('DELETE FROM demo_rows');
            $counts += [
                'users' => Db::exec('DELETE FROM users WHERE is_demo = 1 AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = users.id)'),
                'products_archived' => Db::exec(
                    "UPDATE products SET status = 'archived', is_demo = 0 WHERE is_demo = 1
                     AND (EXISTS (SELECT 1 FROM order_items oi WHERE oi.product_id = products.id)
                       OR EXISTS (SELECT 1 FROM purchase_items pi WHERE pi.product_id = products.id))",
                ),
            ];
            $removed = Db::column('SELECT id FROM products WHERE is_demo = 1');
            $counts['products'] = Db::exec('DELETE FROM products WHERE is_demo = 1');
            $counts['ratings'] = Db::exec(
                "UPDATE products p LEFT JOIN (
                     SELECT product_id, AVG(rating) AS average, COUNT(*) AS total FROM reviews WHERE status = 'approved' GROUP BY product_id
                 ) r ON r.product_id = p.id
                 SET p.rating_avg = COALESCE(r.average, 0), p.rating_count = COALESCE(r.total, 0), p.rating_is_demo = 0
                 WHERE p.rating_is_demo = 1",
            );
            Db::exec(
                "UPDATE products p LEFT JOIN (
                     SELECT oi.product_id, SUM(oi.qty) AS units FROM order_items oi JOIN orders o ON o.id = oi.order_id
                     WHERE o.status NOT IN ('pending_payment', 'cancelled') GROUP BY oi.product_id
                 ) s ON s.product_id = p.id
                 SET p.sold_count = COALESCE(s.units, 0)",
            );
            Db::exec('UPDATE coupons SET used_count = (SELECT COUNT(*) FROM coupon_redemptions r WHERE r.coupon_id = coupons.id)');
            return $counts;
        });
        $kept = Db::column('SELECT storage_path FROM digital_files');
        array_map(Uploads::deleteEbook(...), array_diff($files, $kept));
        SearchIndexer::remove($removed);
        CategoryTree::flush();
        return $result;
    }
}
