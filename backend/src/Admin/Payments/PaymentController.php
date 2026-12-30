<?php
declare(strict_types=1);

namespace Gimt\Admin\Payments;

use Gimt\Admin\Common\ListQuery;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Store\Payments\PaymentService;
use Gimt\Support\Audit;

/** /admin/payments and /admin/refunds */
final class PaymentController
{
    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('o.order_number', 'o.contact_name', 'pay.gateway_order_id', 'pay.gateway_payment_id')
            ->filter('pay.status', $request->enum('status', ['created', 'pending', 'success', 'failed', 'expired', 'refunded']))
            ->filter('pay.gateway', $request->enum('gateway', ['cashfree', 'cod', 'simulator']))
            ->dates('pay.created_at')
            ->sort(['newest' => 'pay.created_at DESC, pay.id DESC'], 'newest')
            ->respond(PaymentRows::PAYMENT_COLUMNS, PaymentRows::PAYMENT_FROM, PaymentRows::payment(...));
    }

    /** POST /payments/{id}/sync asks the gateway for the current state. */
    public function sync(Request $request, int $id): Response
    {
        $before = $this->find($id);
        $status = PaymentService::syncPayment($id);
        Audit::log($request, 'payment.sync', 'payment', $id, "Checked the payment of {$before['order_number']} with the gateway: $status");
        return Response::json($this->find($id));
    }

    public function refunds(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('o.order_number', 'r.refund_ref', 'r.gateway_refund_id', 'r.reason')
            ->filter('r.status', $request->enum('status', ['pending', 'success', 'failed']))
            ->filter('r.mode', $request->enum('mode', ['gateway', 'manual']))
            ->dates('r.created_at')
            ->sort(['newest' => 'r.id DESC'], 'newest')
            ->respond(PaymentRows::REFUND_COLUMNS, PaymentRows::REFUND_FROM, PaymentRows::refund(...));
    }

    private function find(int $id): array
    {
        $row = Db::one('SELECT ' . PaymentRows::PAYMENT_COLUMNS . ' FROM ' . PaymentRows::PAYMENT_FROM . ' WHERE pay.id = ?', [$id]);
        return PaymentRows::payment($row ?? throw ApiException::notFound('This payment no longer exists.'));
    }
}
