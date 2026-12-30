<?php
declare(strict_types=1);

namespace Gimt\Store\Reviews;

use Gimt\Core\Db;
use Gimt\Support\CategoryTree;

final class Ratings
{
    private const REAL = "product_id = ? AND status = 'approved' AND is_demo = 0";

    /**
     * Call after a review is approved, rejected, edited or deleted. Real reviews replace the seeded demo rating;
     * without any, the demo rating stays and an ordinary product goes back to "not rated".
     */
    public static function recalculate(int $productId): void
    {
        $real = Db::value('SELECT COUNT(*) FROM reviews WHERE ' . self::REAL, [$productId]);
        Db::exec(
            'UPDATE products SET rating_avg = COALESCE((SELECT ROUND(AVG(rating), 2) FROM reviews WHERE ' . self::REAL . '), 0),
                    rating_count = (SELECT COUNT(*) FROM reviews WHERE ' . self::REAL . '), rating_is_demo = 0
             WHERE id = ?' . ($real > 0 ? '' : ' AND rating_is_demo = 0'),
            [$productId, $productId, $productId],
        );
        CategoryTree::flush();
    }

    /** The only rating allowed in structured data: approved reviews of real customers. @return array{avg: float, count: int}|null */
    public static function structured(int $productId): ?array
    {
        $row = Db::one('SELECT ROUND(AVG(rating), 2) AS average, COUNT(*) AS total FROM reviews WHERE ' . self::REAL, [$productId]);
        return $row['total'] > 0 ? ['avg' => (float) $row['average'], 'count' => $row['total']] : null;
    }
}
