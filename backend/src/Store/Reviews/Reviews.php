<?php
declare(strict_types=1);

namespace Gimt\Store\Reviews;

use Gimt\Core\Db;
use Gimt\Support\Format;
use Gimt\Support\ProductCards;

/** Review rows as in api.ts */
final class Reviews
{
    private const COLUMNS = 'r.id, r.author_name, r.rating, r.title, r.body, r.is_verified, r.admin_reply, r.created_at, r.status';

    /** @return list<array> Review[]; $withStatus is for the author's own list */
    public static function find(string $where, array $params, string $order, int $limit, int $offset = 0, bool $withProduct = false, bool $withStatus = false): array
    {
        $product = $withProduct ? ', p.name AS product_name, p.slug AS product_slug, p.image AS product_image' : '';
        return array_map(static fn (array $row): array => [
            'id' => $row['id'],
            'author_name' => $row['author_name'],
            'rating' => $row['rating'],
            'title' => $row['title'],
            'body' => $row['body'],
            'is_verified' => (bool) $row['is_verified'],
            'admin_reply' => $row['admin_reply'],
            'created_at' => Format::iso($row['created_at']),
        ] + ($withStatus ? ['status' => $row['status']] : []) + ($withProduct ? ['product' => ['name' => $row['product_name'], 'slug' => $row['product_slug'], 'image' => $row['product_image']]] : []), Db::all(
            'SELECT ' . self::COLUMNS . "$product FROM reviews r JOIN products p ON p.id = r.product_id JOIN categories c ON c.id = p.category_id WHERE $where ORDER BY $order LIMIT ? OFFSET ?",
            [...$params, $limit, $offset],
        ));
    }

    /** Approved, featured reviews of products that shoppers can open. */
    public static function featured(int $limit): array
    {
        return self::find("r.status = 'approved' AND r.is_featured = 1 AND r.body IS NOT NULL AND " . ProductCards::VISIBLE, [], 'r.created_at DESC, r.id DESC', $limit, withProduct: true);
    }
}
