<?php
declare(strict_types=1);

namespace Gimt\Admin\Orders;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Courier\Bookings;
use Gimt\Courier\Partners;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Orders\ReturnService;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\Audit;
use Gimt\Support\Money;
use Gimt\Support\Permissions;

/** /admin/orders. Every change goes through OrderService and PaymentService, which own stock, mail and events. */
final class OrderController
{
    private const STATUSES = ['pending_payment', 'placed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'returned'];

    public function index(Request $request): Response
    {
        return self::filtered($request)
            ->filter('o.status', $request->enum('status', self::STATUSES))
            ->filter("(o.status IN ('placed', 'processing'))", $request->query('status') === 'to_pack' ? 1 : null)
            ->sort([
                'newest' => 'o.created_at DESC, o.id DESC',
                'oldest' => 'o.created_at, o.id',
                'amount_desc' => 'o.grand_total DESC, o.id DESC',
                'amount_asc' => 'o.grand_total, o.id',
            ], 'newest')
            ->respond(OrderRows::COLUMNS, OrderRows::FROM, OrderRows::shape(...), ['status_counts' => self::statusCounts($request)]);
    }

    public function show(Request $request, int $id): Response
    {
        return Response::json(OrderDetails::build($id));
    }

    /** POST /orders/{id}/status */
    public function status(Request $request, int $id): Response
    {
        $input = $request->validate(['status' => 'required|in:' . implode(',', self::STATUSES), 'message' => 'string|max:300', 'notify' => 'bool|default:1']);
        $number = OrderDetails::row($id)['order_number'];
        self::moveTo($input['status'], $id, static fn () => OrderService::transition($id, $input['status'], $input['message'], $request->admin['id'], $input['notify']));
        Audit::log($request, 'order.status', 'order', $id, "Marked $number as " . self::label($input['status']));
        return $this->show($request, $id);
    }

    /** POST /orders/{id}/ship */
    public function ship(Request $request, int $id): Response
    {
        $input = $request->validate(['courier' => 'required|string|max:80', 'tracking_number' => 'required|string|max:80', 'tracking_url' => 'url|max:300', 'eta' => 'date']);
        $number = OrderDetails::row($id)['order_number'];
        self::moveTo('shipped', $id, static fn (): int => OrderService::ship($id, $input, $request->admin['id']));
        Audit::log($request, 'order.ship', 'order', $id, "Shipped $number with {$input['courier']}, {$input['tracking_number']}");
        return $this->show($request, $id);
    }

    /** POST /orders/{id}/cancel */
    public function cancel(Request $request, int $id): Response
    {
        ['reason' => $reason] = $request->validate(['reason' => 'required|string|max:255']);
        $number = OrderDetails::row($id)['order_number'];
        OrderService::cancel($id, $reason, $request->admin['id'], byAdmin: true);
        Audit::log($request, 'order.cancel', 'order', $id, "Cancelled $number: $reason");
        return $this->show($request, $id);
    }

    /** PATCH /orders/{id} */
    public function note(Request $request, int $id): Response
    {
        ['admin_note' => $note] = $request->validate(['admin_note' => 'text|max:5000']);
        $number = OrderDetails::row($id)['order_number'];
        Write::run($request, 'order.note', $id, "Changed the note on $number", static fn (): int => Db::update('orders', ['admin_note' => $note], ['id' => $id]));
        return $this->show($request, $id);
    }

    /** POST /orders/bulk-status: orders that cannot move are skipped with the reason. */
    public function bulkStatus(Request $request): Response
    {
        $input = $request->validate(['ids' => 'required|array|max:100', 'ids.*' => 'required|int', 'status' => 'required|in:processing,packed,shipped,out_for_delivery,delivered']);
        $updated = 0;
        $skipped = [];
        foreach (Db::pairs('SELECT id, order_number FROM orders WHERE id IN (' . Db::in($input['ids']) . ') ORDER BY id', $input['ids']) as $id => $number) {
            try {
                self::moveTo($input['status'], $id, static fn () => OrderService::transition($id, $input['status'], null, $request->admin['id']));
                Audit::log($request, 'order.status', 'order', $id, "Marked $number as " . self::label($input['status']));
                $updated++;
            } catch (ApiException $e) {
                $skipped[] = ['order_number' => $number, 'reason' => $e->getMessage()];
            }
        }
        return Response::json(['updated' => $updated, 'skipped' => $skipped]);
    }

    /** GET /orders/{id}/invoice */
    public function invoice(Request $request, int $id): Response
    {
        OrderDetails::row($id);
        return Response::json(OrderService::invoice($id));
    }

    /** POST /orders/{id}/refund. With return_id it also completes that return, which is a change to the order. */
    public function refund(Request $request, int $id): Response
    {
        $input = $request->validate(['amount' => 'required|numeric|min:0.01', 'reason' => 'required|string|max:255', 'mode' => 'required|in:gateway,manual', 'return_id' => 'int']);
        $number = OrderDetails::row($id)['order_number'];
        $amount = Money::paise($input['amount']);
        if ($input['return_id'] === null) {
            PaymentService::refund($id, $amount, $input['reason'], $input['mode'], $request->admin['id']);
        } else {
            Permissions::can($request->admin['role'], 'orders', 'edit') || throw ApiException::forbidden();
            ReturnService::refund($input['return_id'], $id, $amount, $input['reason'], $input['mode'], $request->admin['id']);
        }
        Audit::log($request, 'order.refund', 'order', $id, 'Refunded ' . Money::format($amount) . " on $number ({$input['mode']}): {$input['reason']}");
        return $this->show($request, $id);
    }

    /** An order whose parcel is booked with a shipping partner becomes "shipped" through that booking, or two parcels would leave. */
    private static function moveTo(string $status, int $id, callable $change): void
    {
        Db::tx(static function () use ($status, $id, $change): void {
            if ($status === 'shipped') {
                OrderService::lock($id); // so that nobody books at this moment
                $booking = Bookings::open($id);
                if ($booking !== null) {
                    throw ApiException::conflict('A parcel for this order is booked with ' . Partners::label($booking['partner']) . '. Mark that booking as shipped, or cancel it first.');
                }
            }
            $change();
        });
    }

    /** Every list filter except the status, so the tabs can show how many orders each status has. */
    private static function filtered(Request $request): ListQuery
    {
        return ListQuery::from($request)
            ->search('o.order_number', 'o.contact_name', 'o.contact_email', 'o.contact_phone', 'o.invoice_number')
            ->filter('o.payment_status', $request->enum('payment_status', ['unpaid', 'paid', 'failed', 'partially_refunded', 'refunded']))
            ->filter('o.payment_method', $request->enum('payment_method', ['cashfree', 'cod']))
            ->dates('o.created_at');
    }

    /** @return array<string, int> */
    private static function statusCounts(Request $request): array
    {
        $filters = [];
        foreach (['q', 'payment_status', 'payment_method', 'from', 'to'] as $name) {
            $filters[$name] = $request->query($name);
        }
        $columns = 'COUNT(*) AS `all`';
        foreach (self::STATUSES as $status) {
            $columns .= ", COALESCE(SUM(o.status = '$status'), 0) AS $status";
        }
        // A request without page numbers: the counts are one row, whatever page of the list is open.
        return array_map('intval', self::filtered(new Request('GET', $request->path, $filters))->rows($columns, OrderRows::FROM)[0]);
    }

    private static function label(string $status): string
    {
        return str_replace('_', ' ', $status);
    }
}
