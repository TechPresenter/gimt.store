<?php
declare(strict_types=1);

namespace Gimt\Admin\Payments;

use Gimt\Support\Format;

/** AdminPayment and AdminRefund, shared by the payment lists and the order page. */
final class PaymentRows
{
    public const PAYMENT_COLUMNS = 'pay.id, pay.gateway, pay.account, pay.gateway_order_id, pay.gateway_payment_id, pay.amount, pay.status, pay.method, pay.error_message,
        pay.paid_at, pay.created_at, o.order_number, o.contact_name';
    public const PAYMENT_FROM = 'payments pay JOIN orders o ON o.id = pay.order_id';
    public const REFUND_COLUMNS = 'r.id, r.return_id, r.refund_ref, r.gateway_refund_id, r.amount, r.reason, r.mode, r.status, r.created_at, o.order_number, u.name AS created_by';
    public const REFUND_FROM = 'refunds r JOIN orders o ON o.id = r.order_id LEFT JOIN users u ON u.id = r.user_id';

    public static function payment(array $row): array
    {
        return [
            'id' => $row['id'],
            'order_number' => $row['order_number'],
            'gateway' => $row['gateway'],
            'is_test' => str_starts_with((string) $row['account'], 'sandbox:'),
            'gateway_order_id' => $row['gateway_order_id'],
            'gateway_payment_id' => $row['gateway_payment_id'],
            'amount' => Format::money($row['amount']),
            'status' => $row['status'],
            'method' => $row['method'],
            'error_message' => $row['error_message'],
            'paid_at' => Format::iso($row['paid_at']),
            'created_at' => Format::iso($row['created_at']),
            'customer_name' => $row['contact_name'],
        ];
    }

    public static function refund(array $row): array
    {
        return [
            'id' => $row['id'],
            'order_number' => $row['order_number'],
            'return_id' => $row['return_id'],
            'refund_ref' => $row['refund_ref'],
            'gateway_refund_id' => $row['gateway_refund_id'],
            'amount' => Format::money($row['amount']),
            'reason' => $row['reason'],
            'mode' => $row['mode'],
            'status' => $row['status'],
            'created_at' => Format::iso($row['created_at']),
            'created_by' => $row['created_by'],
        ];
    }
}
