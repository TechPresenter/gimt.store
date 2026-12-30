<?php
declare(strict_types=1);

namespace Gimt\Admin\Dashboard;

use Gimt\Admin\Common\DateRange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;
use Gimt\Support\Isbn;
use Gimt\Support\Permissions;

final class DashboardController
{
    private const SEARCH_LIMIT = 5;

    public function show(Request $request): Response
    {
        $showOrders = Permissions::can($request->admin['role'], 'orders', 'view');
        return Response::json((new Dashboard(DateRange::fromRequest($request)))->toArray($showOrders));
    }

    /** Top bar search. Sections the role cannot open stay empty. */
    public function search(Request $request): Response
    {
        $role = $request->admin['role'];
        $query = ltrim($request->query('q') ?? '', '#');
        $exact = preg_match('/^[a-z]+\d+$/i', $query) ? "o.order_number = '$query' DESC, " : '';
        $find = static fn (string $resource, callable $rows): array => mb_strlen($query) >= 2 && Permissions::can($role, $resource, 'view') ? $rows() : [];

        return Response::json([
            'orders' => $find('orders', static fn (): array => array_map(
                static fn (array $row): array => ['grand_total' => Format::money($row['grand_total'])] + $row,
                ListQuery::from($request)
                    ->search("CONCAT('#', o.order_number)", 'o.contact_name', 'o.contact_email', 'o.contact_phone')
                    ->sort(['newest' => $exact . 'o.id DESC'], 'newest')
                    ->first(self::SEARCH_LIMIT, 'o.id, o.order_number, o.contact_name AS customer, o.grand_total, o.status', 'orders o'),
            )),
            'products' => $find('products', static function () use ($request, $query): array {
                $isbn = Isbn::to13($query);
                $list = ListQuery::from($request)->sort(['popular' => "p.status = 'archived', p.sold_count DESC, p.id"], 'popular');
                $isbn === null ? $list->search('p.name', 'p.sku', 'p.search_text') : $list->where('pb.isbn13 = ? OR pb.isbn10 = ?', [$isbn, Isbn::to10($query)]);
                return $list->first(self::SEARCH_LIMIT, 'p.id, p.name, p.sku, pb.isbn13, p.image', 'products p LEFT JOIN product_books pb ON pb.product_id = p.id');
            }),
            'customers' => $find('customers', static fn (): array => ListQuery::from($request)
                ->where("u.role = 'customer'")
                ->search('u.name', 'u.email', 'u.phone')
                ->sort(['newest' => 'u.id DESC'], 'newest')
                ->first(self::SEARCH_LIMIT, 'u.id, u.name, u.email, u.phone', 'users u')),
        ]);
    }

    public function notifications(Request $request): Response
    {
        $types = Notifications::types($request->admin['role']);
        return ListQuery::from($request)
            ->where('n.type IN (' . Db::in($types) . ')', $types)
            ->sort(['newest' => 'n.id DESC'], 'newest')
            ->respond('n.*', 'notifications n', static fn (array $row): array => [
                'id' => $row['id'],
                'type' => $row['type'],
                'title' => $row['title'],
                'body' => $row['body'],
                'link' => $row['link'],
                'read' => $row['read_at'] !== null,
                'created_at' => Format::iso($row['created_at']),
            ], ['unread' => Notifications::unread($request->admin['role'])]);
    }

    /** Without ids everything the role can see is marked. */
    public function markRead(Request $request): Response
    {
        $ids = $request->validate(['ids' => 'array|max:200', 'ids.*' => 'required|int'])['ids'];
        $types = Notifications::types($request->admin['role']);
        Db::exec(
            'UPDATE notifications SET read_at = NOW() WHERE read_at IS NULL AND type IN (' . Db::in($types) . ')' . ($ids === [] ? '' : ' AND id IN (' . Db::in($ids) . ')'),
            [...$types, ...$ids],
        );
        return Response::json(['unread' => Notifications::unread($request->admin['role'])]);
    }
}
