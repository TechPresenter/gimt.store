<?php
declare(strict_types=1);

namespace Gimt\Store\Reviews;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\RateLimiter;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Catalog\ProductPage;
use Gimt\Support\Notifier;
use PDOException;

final class ReviewController
{
    private const ORDER = ['newest' => 'r.created_at DESC, r.id DESC', 'highest' => 'r.rating DESC, r.created_at DESC, r.id DESC', 'lowest' => 'r.rating, r.created_at DESC, r.id DESC'];

    /** Approved reviews. The average and histogram cover the listed reviews whatever the rating filter. */
    public function index(Request $request, string $slug): Response
    {
        $id = ProductPage::find($slug)['id'];
        $rating = $request->int('rating', null, 1, 5);
        [$page, $perPage] = [$request->page(), $request->perPage(10)];
        $counts = Db::pairs("SELECT rating, COUNT(*) FROM reviews WHERE product_id = ? AND status = 'approved' GROUP BY rating", [$id]);
        $histogram = array_map(static fn (int $stars): int => $counts[$stars] ?? 0, [5, 4, 3, 2, 1]);
        $all = array_sum($histogram);
        $sum = array_sum(array_map(static fn (int $stars, int $n): int => $stars * $n, [5, 4, 3, 2, 1], $histogram));

        return Response::paginated(
            Reviews::find("r.product_id = ? AND r.status = 'approved'" . ($rating === null ? '' : ' AND r.rating = ?'), $rating === null ? [$id] : [$id, $rating],
                self::ORDER[$request->enum('sort', array_keys(self::ORDER), 'newest')], $perPage, ($page - 1) * $perPage),
            $rating === null ? $all : $counts[$rating] ?? 0,
            $page,
            $perPage,
            ['rating_avg' => $all === 0 ? 0 : round($sum / $all, 2), 'rating_count' => $all, 'histogram' => $histogram],
        )->cachePublic();
    }

    /** The customer's own reviews, including those still waiting for approval. */
    public function mine(Request $request): Response
    {
        [$page, $perPage] = [$request->page(), $request->perPage()];
        return Response::paginated(
            Reviews::find('r.user_id = ?', [$request->user['id']], 'r.created_at DESC, r.id DESC', $perPage, ($page - 1) * $perPage, withProduct: true, withStatus: true),
            Db::value('SELECT COUNT(*) FROM reviews WHERE user_id = ?', [$request->user['id']]),
            $page,
            $perPage,
        );
    }

    /** Buyers only, once per product; published after moderation. */
    public function store(Request $request, string $slug): Response
    {
        $input = $request->validate(['rating' => 'required|int|min:1|max:5', 'title' => 'string|max:120', 'body' => 'text|max:3000']);
        $user = $request->user;
        $product = Db::one("SELECT id, name FROM products WHERE slug = ? AND status <> 'draft'", [$slug]) ?? throw ApiException::notFound('This product does not exist.');
        $orderItem = Db::value(
            "SELECT oi.id FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.user_id = ? AND oi.product_id = ?
             AND (o.status = 'delivered' OR (oi.type = 'digital' AND o.payment_status IN ('paid', 'partially_refunded'))) ORDER BY oi.id DESC LIMIT 1",
            [$user['id'], $product['id']],
        ) ?? throw ApiException::forbidden('You can review this product after it has been delivered to you.');
        RateLimiter::hit('review', (string) $user['id'], 20, 3600);
        try {
            $id = Db::insert('reviews', $input + [
                'product_id' => $product['id'],
                'user_id' => $user['id'],
                'order_item_id' => $orderItem,
                'author_name' => mb_substr($user['name'], 0, 80),
                'is_verified' => true,
            ]);
        } catch (PDOException $e) {
            throw Db::isDuplicate($e) ? ApiException::conflict('You have already reviewed this product.') : $e;
        }
        Notifier::add('review', "New {$input['rating']}-star review", "{$product['name']} · {$user['name']}", '/admin/reviews?status=pending');
        return Response::json(Reviews::find('r.id = ?', [$id], 'r.id', 1, withProduct: true, withStatus: true)[0], status: 201);
    }
}
