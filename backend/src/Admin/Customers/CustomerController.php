<?php
declare(strict_types=1);

namespace Gimt\Admin\Customers;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Orders\OrderRows;
use Gimt\Admin\Common\Sales;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Auth;
use Gimt\Support\Format;

/** /admin/customers. Staff accounts never appear here, so customer support cannot block an administrator. */
final class CustomerController
{
    private const RECENT_ORDERS = 50;

    public function index(Request $request): Response
    {
        $from = 'users u';
        $sort = $request->enum('sort', ['newest', 'name', 'orders', 'spent', 'last_order'], 'newest');
        if (in_array($sort, ['orders', 'spent', 'last_order'], true)) {
            $from .= ' LEFT JOIN (SELECT o.user_id, COUNT(*) AS orders, SUM(' . Sales::REVENUE . ') AS spent, MAX(o.placed_at) AS last_order
                FROM orders o WHERE ' . Sales::COUNTED . ' GROUP BY o.user_id) s ON s.user_id = u.id';
        }
        $list = ListQuery::from($request)
            ->where("u.role = 'customer'")
            ->search('u.name', 'u.email', 'u.phone')
            ->filter('u.status', $request->enum('status', ['active', 'blocked']))
            ->dates('u.created_at')
            ->sort([
                'newest' => 'u.id DESC',
                'name' => 'u.name, u.id',
                'orders' => 's.orders DESC, u.id DESC',
                'spent' => 's.spent DESC, u.id DESC',
                'last_order' => 's.last_order DESC, u.id DESC',
            ], 'newest');
        $users = $list->rows('u.*', $from);
        $spending = Spending::of(array_column($users, 'id'));
        return $list->page(array_map(static fn (array $user): array => self::row($user, $spending[$user['id']]), $users), $list->count('users u'));
    }

    public function show(Request $request, int $id): Response
    {
        $user = $this->find($id);
        $addresses = Db::all('SELECT id, label, name, phone, line1, line2, landmark, city, state, pincode, is_default FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC', [$id]);
        return Response::json(self::row($user, Spending::of([$id])[$id]) + [
            'email_verified' => $user['email_verified_at'] !== null,
            'marketing_opt_in' => (bool) $user['marketing_opt_in'],
            'admin_note' => $user['admin_note'],
            'addresses' => array_map(static fn (array $a): array => ['is_default' => (bool) $a['is_default']] + $a, $addresses),
            'orders' => array_map(OrderRows::shape(...), Db::all(
                'SELECT ' . OrderRows::COLUMNS . ' FROM ' . OrderRows::FROM . ' WHERE o.user_id = ? ORDER BY o.id DESC LIMIT ' . self::RECENT_ORDERS,
                [$id],
            )),
            'wishlist_count' => Db::value('SELECT COUNT(*) FROM wishlists WHERE user_id = ?', [$id]),
            'review_count' => Db::value('SELECT COUNT(*) FROM reviews WHERE user_id = ?', [$id]),
        ]);
    }

    public function update(Request $request, int $id): Response
    {
        $user = $this->find($id);
        $changes = $request->validate(['status' => 'required|in:active,blocked', 'admin_note' => 'text|max:5000'], partial: true);
        $status = $changes['status'] ?? $user['status'];
        $verb = $status === $user['status'] ? 'Changed' : ($status === 'blocked' ? 'Blocked' : 'Unblocked');
        Write::run($request, 'customer.update', $id, "$verb customer {$user['name']}", static function () use ($changes, $id, $status): void {
            Db::update('users', $changes, ['id' => $id]);
            if ($status === 'blocked') {
                Auth::endSessions($id);
            }
        });
        return $this->show($request, $id);
    }

    private function find(int $id): array
    {
        return Db::one("SELECT * FROM users WHERE id = ? AND role = 'customer'", [$id]) ?? throw ApiException::notFound('This customer does not exist, or is a staff account.');
    }

    /** CustomerRow */
    private static function row(array $user, array $spending): array
    {
        return [
            'id' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'phone' => $user['phone'],
            'avatar' => $user['avatar'],
            'status' => $user['status'],
            'created_at' => Format::iso($user['created_at']),
        ] + $spending;
    }
}
