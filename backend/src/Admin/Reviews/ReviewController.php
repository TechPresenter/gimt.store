<?php
declare(strict_types=1);

namespace Gimt\Admin\Reviews;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Reviews\Ratings;
use Gimt\Support\Format;

/** /admin/reviews */
final class ReviewController
{
    private const COLUMNS = 'r.*, p.name AS product_name, p.slug, p.image';
    private const FROM = 'reviews r JOIN products p ON p.id = r.product_id';
    private const STATUSES = ['pending', 'approved', 'rejected'];

    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('p.name', 'r.author_name', 'r.title', 'r.body')
            ->filter('r.status', $request->enum('status', self::STATUSES))
            ->filter('r.rating', $request->int('rating', null, 1, 5))
            ->sort(['newest' => 'r.id DESC', 'highest' => 'r.rating DESC, r.id DESC', 'lowest' => 'r.rating, r.id DESC'], 'newest')
            ->respond(self::COLUMNS, self::FROM, self::shape(...));
    }

    public function update(Request $request, int $id): Response
    {
        $review = $this->find($id);
        $changes = $request->validate(['status' => 'required|in:' . implode(',', self::STATUSES), 'is_featured' => 'bool', 'admin_reply' => 'text|max:2000'], partial: true);
        $status = $changes['status'] ?? $review['status'];
        if ($status !== 'approved') {
            if ($changes['is_featured'] ?? false) {
                throw ApiException::validation(['is_featured' => 'Approve the review before showing it on the homepage.']);
            }
            $changes['is_featured'] = false;
        }
        $verb = $status === $review['status'] ? 'Changed' : ucfirst($status);
        Write::run($request, 'review.update', $id, "$verb the review by {$review['author_name']} of {$review['product_name']}", static function () use ($changes, $id, $review): void {
            Db::update('reviews', $changes, ['id' => $id]);
            Ratings::recalculate($review['product_id']);
        });
        ContentChange::published("/product/{$review['slug']}");
        return Response::json(self::shape($this->find($id)));
    }

    public function destroy(Request $request, int $id): Response
    {
        $review = $this->find($id);
        Write::run($request, 'review.delete', $id, "Deleted the review by {$review['author_name']} of {$review['product_name']}", static function () use ($id, $review): void {
            Db::delete('reviews', ['id' => $id]);
            Ratings::recalculate($review['product_id']);
        });
        ContentChange::published("/product/{$review['slug']}");
        return Response::json(['ok' => true]);
    }

    private function find(int $id): array
    {
        return Db::one('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE r.id = ?', [$id]) ?? throw ApiException::notFound('This review no longer exists.');
    }

    /** AdminReview */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'product' => ['id' => $row['product_id'], 'name' => $row['product_name'], 'slug' => $row['slug'], 'image' => $row['image']],
            'author_name' => $row['author_name'],
            'rating' => $row['rating'],
            'title' => $row['title'],
            'body' => $row['body'],
            'status' => $row['status'],
            'is_verified' => (bool) $row['is_verified'],
            'is_featured' => (bool) $row['is_featured'],
            'is_demo' => (bool) $row['is_demo'],
            'admin_reply' => $row['admin_reply'],
            'created_at' => Format::iso($row['created_at']),
        ];
    }
}
