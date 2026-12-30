<?php
declare(strict_types=1);

namespace Gimt\Store\Library;

use Gimt\Core\Db;
use Gimt\Support\Settings;

/** The files a digital product gives its buyer: its own and, for a set, those of the digital products in it. */
final class PaidFiles
{
    private const PAID = 'f.is_active = 1 AND f.is_sample = 0';

    /** f = digital_files, fo.owner_id = the product that was bought. */
    public const FROM = "(SELECT id AS owner_id, id AS product_id FROM products
        UNION SELECT bi.bundle_id, bi.product_id FROM product_bundle_items bi JOIN products bp ON bp.id = bi.product_id AND bp.type = 'digital') fo
        JOIN digital_files f ON f.product_id = fo.product_id AND " . self::PAID;

    /** SQL on p = products: 0 for a digital product that has no file of its own and is not a set in which every e-book has one. */
    public const READY = "(p.type <> 'digital'
        OR EXISTS (SELECT 1 FROM digital_files f WHERE f.product_id = p.id AND " . self::PAID . ")
        OR COALESCE((SELECT MIN(EXISTS (SELECT 1 FROM digital_files f WHERE f.product_id = bp.id AND " . self::PAID . "))
            FROM product_bundle_items bi JOIN products bp ON bp.id = bi.product_id AND bp.type = 'digital' WHERE bi.bundle_id = p.id), 0))";

    public static function count(int $productId): int
    {
        return Db::value('SELECT COUNT(*) FROM ' . self::FROM . ' WHERE fo.owner_id = ?', [$productId]);
    }

    /**
     * How often a purchase may be downloaded. The setting is meant per file, so that a large set can be fetched completely.
     *
     * @param int $granted digital_entitlements.max_downloads; it stays when files are put together or removed later
     */
    public static function limit(int $files, int $granted = 0): int
    {
        return max($granted, Settings::get('max_downloads') * max(1, $files));
    }
}
