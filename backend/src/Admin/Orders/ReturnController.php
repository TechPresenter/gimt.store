<?php
declare(strict_types=1);

namespace Gimt\Admin\Orders;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Orders\ReturnService;
use Gimt\Support\Audit;
use Gimt\Support\Format;
use Gimt\Support\Money;

/** /admin/returns */
final class ReturnController
{
    private const STATUSES = ['requested', 'approved', 'rejected', 'received', 'refunded'];
    private const COLUMNS = 'rr.*, o.order_number, o.contact_name, oi.name AS item_name, oi.line_total, oi.qty AS line_qty';
    private const FROM = 'return_requests rr JOIN orders o ON o.id = rr.order_id JOIN order_items oi ON oi.id = rr.order_item_id';

    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('o.order_number', 'o.contact_name', 'oi.name')
            ->filter('rr.status', $request->enum('status', self::STATUSES))
            ->filter("(rr.status IN ('requested', 'approved', 'received'))", $request->query('status') === 'open' ? 1 : null)
            ->sort(['newest' => 'rr.id DESC'], 'newest')
            ->respond(self::COLUMNS, self::FROM, self::shape(...));
    }

    public function update(Request $request, int $id): Response
    {
        $input = $request->validate(['status' => 'required|in:' . implode(',', self::STATUSES), 'admin_note' => 'string|max:500', 'restock' => 'bool']);
        $number = $this->find($id)['order_number'];
        ReturnService::update($id, $input['status'], $input['admin_note'], $input['restock'], $request->admin['id']);
        Audit::log($request, 'return.update', 'return', $id, "Marked a return on $number as {$input['status']}" . ($input['restock'] ? ', back in stock' : ''));
        return Response::json(self::shape($this->find($id)));
    }

    private function find(int $id): array
    {
        return Db::one('SELECT ' . self::COLUMNS . ' FROM ' . self::FROM . ' WHERE rr.id = ?', [$id]) ?? throw ApiException::notFound('This return no longer exists.');
    }

    /** AdminReturnRow */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'order_number' => $row['order_number'],
            'order_item_id' => $row['order_item_id'],
            'item_name' => $row['item_name'],
            'qty' => $row['qty'],
            'reason' => $row['reason'],
            'details' => $row['details'],
            'status' => $row['status'],
            'admin_note' => $row['admin_note'],
            'created_at' => Format::iso($row['created_at']),
            'customer_name' => $row['contact_name'],
            'refund_value' => Money::rupees(ReturnService::refundValue($row['line_total'], $row['line_qty'], $row['qty'])),
        ];
    }
}
