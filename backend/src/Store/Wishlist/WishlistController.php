<?php
declare(strict_types=1);

namespace Gimt\Store\Wishlist;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\ProductCards;

final class WishlistController
{
    private const MAX = 200;

    /** GET /wishlist: ProductCard[], newest first */
    public function index(Request $request): Response
    {
        return Response::json(ProductCards::byIds(self::ids($request)));
    }

    public function add(Request $request, int $productId): Response
    {
        if (ProductCards::count('p.id = ?', [$productId]) === 0) {
            throw ApiException::notFound('This product is no longer available.');
        }
        self::insert($request, [$productId]);
        return $this->result($request);
    }

    public function remove(Request $request, int $productId): Response
    {
        Db::delete('wishlists', ['user_id' => $request->user['id'], 'product_id' => $productId]);
        return $this->result($request);
    }

    /** POST /wishlist/merge: what a guest saved in the browser */
    public function merge(Request $request): Response
    {
        ['ids' => $ids] = $request->validate(['ids' => 'array|max:' . self::MAX, 'ids.*' => 'int|min:1']);
        self::insert($request, array_values(array_unique(array_filter($ids))));
        return $this->result($request);
    }

    /** Products that are gone or hidden are skipped; so is everything over the limit. */
    private static function insert(Request $request, array $productIds): void
    {
        $userId = $request->user['id'];
        $room = self::MAX - Db::value('SELECT COUNT(*) FROM wishlists WHERE user_id = ?', [$userId]);
        if ($productIds !== [] && $room > 0) {
            Db::exec(
                'INSERT IGNORE INTO wishlists (user_id, product_id)
                 SELECT ?, p.id FROM products p JOIN categories c ON c.id = p.category_id WHERE ' . ProductCards::VISIBLE . ' AND p.id IN (' . Db::in($productIds) . ')
                 AND NOT EXISTS (SELECT 1 FROM wishlists w WHERE w.user_id = ? AND w.product_id = p.id) LIMIT ?',
                [$userId, ...$productIds, $userId, $room],
            );
        }
    }

    private function result(Request $request): Response
    {
        return Response::json(['ids' => self::ids($request)]);
    }

    /** @return list<int> */
    private static function ids(Request $request): array
    {
        return Db::column('SELECT product_id FROM wishlists WHERE user_id = ? ORDER BY created_at DESC, product_id DESC', [$request->user['id']]);
    }
}
