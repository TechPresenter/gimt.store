'use client';

import { RefreshCw, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button, IconButton } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { STATUS_SETS } from '@/lib/admin/status';
import { errorMessage } from '@/lib/api-client';
import { dateTime, inr } from '@/lib/format';
import type { AdminOrderDetail, AdminPayment } from '@/types/admin';
import { gatewayName, methodName, REFUND_MODE } from '../payments/names';

/** Asks Cashfree for the current state of a payment. */
export function SyncButton({ payment, onDone }: { payment: AdminPayment; onDone: (payment: AdminPayment) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      const updated = await adminApi.post<AdminPayment>(`/payments/${payment.id}/sync`);
      toast.success(`Cashfree says: ${STATUS_SETS.transaction[updated.status].label.toLowerCase()}`);
      onDone(updated);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return <IconButton size="sm" variant="soft" label={`Check the payment of ${payment.order_number} with Cashfree`} icon={<RefreshCw size={16} />} loading={busy} onClick={() => void run()} />;
}

export function PaymentCard({ order, reload, onRefund }: { order: AdminOrderDetail; reload: () => void; onRefund?: () => void }) {
  const { can } = useAdmin();
  return (
    <ChartCard
      title="Payment"
      description={order.payment_method === 'cod' && order.payment_status === 'unpaid' && order.status !== 'cancelled' ? `Collect ${inr(order.grand_total)} in cash on delivery` : undefined}
      action={
        onRefund && (
          <Button size="sm" variant="outline" icon={<Undo2 size={15} />} onClick={onRefund}>
            Refund
          </Button>
        )
      }
      flush
    >
      <ul className="divide-y divide-line border-t border-line text-sm">
        {order.payments.map((payment) => (
          <li key={`p${payment.id}`} className="flex items-start gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink-900">
                {gatewayName(payment)}
                {payment.method && payment.gateway !== 'cod' && <span className="font-normal text-ink-600"> · {methodName(payment.method)}</span>}
              </p>
              <p className="text-xs text-ink-500">{payment.paid_at ? `Paid on ${dateTime(payment.paid_at)}` : `Started on ${dateTime(payment.created_at)}`}</p>
              {payment.gateway_payment_id && (
                <p className="flex flex-wrap items-center gap-1 text-xs break-all text-ink-500">
                  ID {payment.gateway_payment_id} <CopyButton text={payment.gateway_payment_id} className="min-h-6! px-1!" />
                </p>
              )}
              {payment.error_message && <p className="text-xs text-rose">{payment.error_message}</p>}
            </div>
            {payment.gateway === 'cashfree' && payment.status !== 'success' && can('payments', 'edit') && <SyncButton payment={payment} onDone={reload} />}
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="font-semibold text-ink-900">{inr(payment.amount)}</span>
              <StatusPill set="transaction" value={payment.status} />
            </div>
          </li>
        ))}
        {order.refunds.map((refund) => (
          <li key={`r${refund.id}`} className="flex items-start gap-3 bg-soft px-4 py-3 last:rounded-b-2xl">
            <Undo2 size={17} aria-hidden className="mt-0.5 shrink-0 text-ink-500" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink-900">
                Refund <span className="font-normal text-ink-600">· {REFUND_MODE[refund.mode]}</span>
              </p>
              {refund.reason && <p className="break-words">{refund.reason}</p>}
              <p className="text-xs text-ink-500">
                {refund.refund_ref} · {dateTime(refund.created_at)}
                {refund.created_by && ` · ${refund.created_by}`}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="font-semibold text-ink-900">{inr(-refund.amount)}</span>
              <StatusPill set="refund" value={refund.status} />
            </div>
          </li>
        ))}
        {!order.payments.length && <li className="px-4 py-3">{order.grand_total ? 'No payment has been started yet.' : 'Nothing to pay: the coupon covered the whole order.'}</li>}
      </ul>
    </ChartCard>
  );
}
