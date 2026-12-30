<?php
declare(strict_types=1);

namespace Gimt\Admin\Catalog;

use Gimt\Core\Db;
use Gimt\Store\Library\PaidFiles;

/** What the panel must not take away: files that customers paid for, and those of e-books on sale (PaidFiles::READY). */
final class Downloads
{
    /** @return list<int> the product and the digital sets that contain it: buyers of any of them download its files */
    public static function openedBy(int $productId): array
    {
        return Db::column(
            "SELECT id FROM products WHERE id = ? UNION SELECT s.id FROM product_bundle_items bi JOIN products s ON s.id = bi.bundle_id AND s.type = 'digital' WHERE bi.product_id = ?",
            [$productId, $productId],
        );
    }

    /** @param list<int> $productIds */
    public static function areSold(array $productIds): bool
    {
        return Db::value('SELECT 1 FROM digital_entitlements WHERE revoked_at IS NULL AND product_id IN (' . Db::in($productIds) . ') LIMIT 1', $productIds) !== null;
    }

    /** Whether the product has a file of its own that buyers can download; free samples do not count. */
    public static function hasFile(int $productId): bool
    {
        return Db::value('SELECT 1 FROM digital_files WHERE product_id = ? AND is_active = 1 AND is_sample = 0 LIMIT 1', [$productId]) !== null;
    }

    /**
     * Names of the e-books and sets among these products that the store cannot sell yet for want of a file.
     *
     * @param list<int> $productIds
     * @return list<string>
     */
    public static function withoutFile(array $productIds): array
    {
        return Db::column('SELECT p.name FROM products p WHERE p.id IN (' . Db::in($productIds) . ') AND NOT ' . PaidFiles::READY . ' ORDER BY p.name', $productIds);
    }
}
