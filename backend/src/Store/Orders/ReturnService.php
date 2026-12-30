<?php
declare(strict_types=1);

namespace Gimt\Store\Orders;

use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Store\Checkout\OrderService;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\Format;
use Gimt\Support\Mailer;
use Gimt\Support\MailTemplates;
use Gimt\Support\Money;
use Gimt\Support\Notifier;
use Gimt\Support\Stock;

/** Returns of delivered items: requested → approved → received → refunded, or rejected before the parcel arrives. */
final class ReturnService
{
    private const FLOW = [
        'requested' => ['approved', 'rejected'],
        'approved' => ['received', 'rejected'],
        'received' => ['refunded'],
    ];
    private const EVENTS = [
        'approved' => 'Return approved: %s.',
        'rejected' => 'Return not accepted: %s.',
        'received' => 'We have received your return: %s.',
        'refunded' => 'Return completed and refunded: %s.',
    ];

    /**
     * ReturnRequest in api.ts
     *
     * @param array $input order_item_id, qty, reason, details
     */
    public static function create(int $orderId, int $userId, array $input): array
    {
        return Db::tx(static function () use ($orderId, $userId, $input): array {
            $order = OrderService::lock($orderId);
            $item = Db::one(
                'SELECT oi.*, p.is_returnable FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id WHERE oi.id = ? AND oi.order_id = ?',
                [$input['order_item_id'], $orderId],
            ) ?? throw ApiException::validation(['order_item_id' => 'Choose a product from this order.']);
            $open = self::openQuantities($orderId)[$item['id']] ?? 0;
            $problem = self::problem($order, $item, $open);
            if ($problem !== null) {
                throw ApiException::conflict($problem);
            }
            $left = $item['qty'] - $item['returned_qty'] - $open;
            if ($input['qty'] > $left) {
                throw ApiException::validation(['qty' => "You can return up to $left."]);
            }
            $id = Db::insert('return_requests', [
                'order_id' => $orderId,
                'order_item_id' => $item['id'],
                'user_id' => $userId,
                'qty' => $input['qty'],
                'reason' => $input['reason'],
                'details' => $input['details'],
            ]);
            $what = self::describe($item['name'], $input['qty']);
            OrderService::event($orderId, 'return_requested', "Return requested: $what.", $userId);
            Notifier::add('return', "Return request for {$order['order_number']}", "$what · {$input['reason']}", "/admin/returns?q={$order['order_number']}");
            return self::shape(self::rows('rr.id = ?', [$id])[0]);
        });
    }

    /**
     * A decision by staff. The same status again only changes the note. $restock counts when the parcel is received:
     * it puts the units back on sale. "refunded" needs a refund for this return first, see PaymentService::refund().
     */
    public static function update(int $returnId, string $status, ?string $note, bool $restock, ?int $userId): void
    {
        Db::tx(static function () use ($returnId, $status, $note, $restock, $userId): void {
            $orderId = Db::value('SELECT order_id FROM return_requests WHERE id = ?', [$returnId]) ?? throw ApiException::notFound('This return request does not exist.');
            $order = OrderService::lock($orderId);
            $return = Db::one('SELECT rr.*, oi.product_id, oi.name, oi.line_total, oi.qty AS line_qty FROM return_requests rr JOIN order_items oi ON oi.id = rr.order_item_id WHERE rr.id = ? FOR UPDATE', [$returnId]);
            $changes = $note === null ? [] : ['admin_note' => mb_substr($note, 0, 500)];
            if ($status === $return['status']) {
                Db::update('return_requests', $changes, ['id' => $returnId]);
                return;
            }
            if (!in_array($status, self::FLOW[$return['status']] ?? [], true)) {
                throw ApiException::conflict("A return that is {$return['status']} cannot be changed to $status.");
            }
            if ($status === 'refunded' && !self::isRefunded($order, $return)) {
                throw ApiException::conflict(Db::value("SELECT 1 FROM refunds WHERE order_id = ? AND status = 'pending' LIMIT 1", [$orderId]) === null
                    ? 'Refund the customer first, then mark the return as refunded.'
                    : 'The refund is still on its way. The return can be completed when Cashfree has confirmed it.');
            }
            Db::update('return_requests', ['status' => $status] + $changes, ['id' => $returnId]);
            OrderService::event($orderId, "return_$status", sprintf(self::EVENTS[$status], self::describe($return['name'], $return['qty'])), $userId);
            if ($status === 'approved' || $status === 'rejected') {
                Mailer::queue($order['contact_email'], $order['contact_name'], MailTemplates::returnDecision($order, $return, $status, $changes['admin_note'] ?? null));
            }
            if ($status === 'received') {
                self::receive($order, $return, $restock, $userId);
            }
        });
    }

    /**
     * Refunds a parcel that has arrived. The return is complete when the money has gone back: at once, or when Cashfree
     * confirms a refund it is still working on.
     *
     * @throws ApiException conflict when the return is not waiting for its refund (any more)
     */
    public static function refund(int $returnId, int $orderId, int $amountPaise, string $reason, string $mode, ?int $userId): void
    {
        $refundId = PaymentService::refund($orderId, $amountPaise, $reason, $mode, $userId, $returnId);
        if (Db::value('SELECT status FROM refunds WHERE id = ?', [$refundId]) === 'failed') {
            throw ApiException::conflict('Cashfree did not accept this refund. Try again, or send the money by hand.');
        }
    }

    /** For PaymentService::refund(), with the order locked: two people who work on the same return cannot send the money twice. */
    public static function assertRefundable(int $returnId, int $orderId): void
    {
        $status = Db::value('SELECT status FROM return_requests WHERE id = ? AND order_id = ? FOR UPDATE', [$returnId, $orderId])
            ?? throw ApiException::notFound('This return request does not exist.');
        if ($status !== 'received') {
            throw ApiException::conflict($status === 'refunded' ? 'A colleague has already refunded this return.' : "A return that is $status cannot be refunded yet.");
        }
        if (Db::value("SELECT 1 FROM refunds WHERE return_id = ? AND status = 'pending' LIMIT 1", [$returnId]) !== null) {
            throw ApiException::conflict('The refund for this return is already on its way.');
        }
    }

    /** For PaymentService::settleRefund(), with the order locked: the money for this return has gone back. */
    public static function complete(int $returnId, ?int $userId): void
    {
        $return = Db::one('SELECT rr.order_id, rr.status, rr.qty, oi.name FROM return_requests rr JOIN order_items oi ON oi.id = rr.order_item_id WHERE rr.id = ? FOR UPDATE', [$returnId]);
        if ($return !== null && $return['status'] === 'received') {
            Db::update('return_requests', ['status' => 'refunded'], ['id' => $returnId]);
            OrderService::event($return['order_id'], 'return_refunded', sprintf(self::EVENTS['refunded'], self::describe($return['name'], $return['qty'])), $userId);
        }
    }

    /** What a returned quantity is worth, in paise: its share of what the customer paid for the line. */
    public static function refundValue(string|float $lineTotal, int $lineQty, int $qty): int
    {
        return Money::allocate(Money::paise($lineTotal), [$qty, $lineQty - $qty])[0];
    }

    /** Why an item cannot be returned, or null. @param int $open units in requests that are not decided or received yet */
    public static function problem(array $order, array $item, int $open): ?string
    {
        return match (true) {
            $order['status'] !== 'delivered' || $order['delivered_at'] === null => 'Only delivered products can be returned.',
            $item['type'] === 'digital' => 'E-books and other digital products cannot be returned.',
            !($item['is_returnable'] ?? false) => 'This product cannot be returned.',
            date('Y-m-d') > OrderView::returnDeadline($order['delivered_at']) => 'The return period for this order is over.',
            $item['qty'] - $item['returned_qty'] - $open <= 0 => 'A return is already on record for this product.',
            default => null,
        };
    }

    /** @return array<int, int> order item id => units in open requests */
    public static function openQuantities(int $orderId): array
    {
        return array_map('intval', Db::pairs("SELECT order_item_id, SUM(qty) FROM return_requests WHERE order_id = ? AND status IN ('requested', 'approved') GROUP BY order_item_id", [$orderId]));
    }

    /** ReturnRequest[] */
    public static function ofOrder(array $order): array
    {
        return array_map(self::shape(...), self::rows('rr.order_id = ?', [$order['id']]));
    }

    /**
     * Has money gone back for this return, on top of what the returns marked before it account for? The full value may
     * have been refunded at any time. A refund made since the request may be smaller: the returns policy lets the store
     * deduct the cost of sending the parcel back. A refund that is still running can fail, so it does not count yet.
     */
    private static function isRefunded(array $order, array $return): bool
    {
        $left = Money::paise($order['refunded_total']);
        foreach (Db::all("SELECT rr.qty, oi.line_total, oi.qty AS line_qty FROM return_requests rr JOIN order_items oi ON oi.id = rr.order_item_id WHERE rr.order_id = ? AND rr.status = 'refunded'", [$order['id']]) as $done) {
            $left -= self::refundValue($done['line_total'], $done['line_qty'], $done['qty']);
        }
        return $left >= self::refundValue($return['line_total'], $return['line_qty'], $return['qty'])
            || ($left > 0 && Db::value("SELECT id FROM refunds WHERE order_id = ? AND status = 'success' AND created_at >= ? LIMIT 1", [$order['id'], $return['created_at']]) !== null);
    }

    private static function receive(array $order, array $return, bool $restock, ?int $userId): void
    {
        if ($restock && $return['product_id'] !== null) {
            Stock::release([$return['product_id'] => $return['qty']], $order['id'], 'return', "Return {$return['id']}", $userId);
        }
        Db::exec('UPDATE order_items SET returned_qty = LEAST(qty, returned_qty + ?) WHERE id = ?', [$return['qty'], $return['order_item_id']]);
        $kept = Db::value('SELECT COUNT(*) FROM order_items WHERE order_id = ? AND returned_qty < qty', [$order['id']]);
        if ($kept === 0 && $order['status'] === 'delivered') {
            OrderService::transition($order['id'], 'returned', null, $userId);
        }
    }

    private static function rows(string $where, array $params): array
    {
        return Db::all(
            "SELECT rr.id, o.order_number, rr.order_item_id, oi.name AS item_name, rr.qty, rr.reason, rr.details, rr.status, rr.admin_note, rr.created_at
             FROM return_requests rr JOIN orders o ON o.id = rr.order_id JOIN order_items oi ON oi.id = rr.order_item_id WHERE $where ORDER BY rr.id",
            $params,
        );
    }

    private static function shape(array $row): array
    {
        return ['created_at' => Format::iso($row['created_at'])] + $row;
    }

    private static function describe(string $name, int $qty): string
    {
        return $qty > 1 ? "$qty × $name" : $name;
    }
}
