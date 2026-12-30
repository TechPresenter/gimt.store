'use client';

import { FormField, TextField } from '@/components/admin/kit/form';
import { MoneyInput } from '@/components/admin/kit/inputs';
import { Button } from '@/components/ui/button';
import { RadioCards } from '@/components/ui/choice';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm, type AdminForm } from '@/lib/admin/use-admin-form';
import { inr } from '@/lib/format';
import type { AdminOrderDetail } from '@/types/admin';
import { FormDialog } from '../shared';

export interface RefundValues {
  amount: number | null;
  mode: 'gateway' | 'manual';
  reason: string;
}

const paidOnline = (order: AdminOrderDetail) => order.payments.some((payment) => payment.gateway !== 'cod' && ['success', 'refunded'].includes(payment.status));

export const refundStart = (order: AdminOrderDetail, amount: number | null, reason = ''): RefundValues => ({ amount: Math.min(amount ?? order.refundable_amount, order.refundable_amount), mode: paidOnline(order) ? 'gateway' : 'manual', reason });

export function checkRefund(values: RefundValues, order: AdminOrderDetail): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!values.amount) errors.amount = 'Enter the amount to refund.';
  else if (values.amount > order.refundable_amount) errors.amount = `At most ${inr(order.refundable_amount)} can be refunded.`;
  if (!values.reason.trim()) errors.reason = 'Enter a reason.';
  return errors;
}

/** With a return, that return is completed in the same step, so that nobody can refund it a second time. */
export const sendRefund = (order: AdminOrderDetail, { amount, mode, reason }: RefundValues, returnId?: number) => adminApi.post<AdminOrderDetail>(`/orders/${order.id}/refund`, { amount, mode, reason, return_id: returnId });

/** Amount, way and reason of a refund; also used when a returned parcel is refunded. */
export function RefundFields<T extends RefundValues>({ form, order }: { form: AdminForm<T>; order: AdminOrderDetail }) {
  // A generic form cannot prove that its paths include these three, although T does.
  const refund = form as unknown as AdminForm<RefundValues>;
  const online = paidOnline(order);
  const max = order.refundable_amount;
  return (
    <>
      <FormField
        form={refund}
        name="amount"
        label="Amount"
        required
        hint={`Up to ${inr(max)} can be refunded.`}
        aside={
          refund.values.amount !== max && (
            <Button variant="ghost" size="sm" className="-my-2" onClick={() => refund.set('amount', max)}>
              Full amount
            </Button>
          )
        }
      >
        {(f) => <MoneyInput {...f} />}
      </FormField>
      <RadioCards
        legend="How is the money sent?"
        className="gap-2"
        value={refund.values.mode}
        onChange={(mode) => refund.set('mode', mode)}
        options={[
          { value: 'gateway', title: 'To the original payment method', description: online ? 'Cashfree sends it back to the UPI, card or bank account used. Usually 5 to 7 working days.' : 'Not possible: this order was not paid online.', disabled: !online },
          { value: 'manual', title: 'By hand', description: 'You send it yourself by UPI, bank transfer or cash. This only records it.' },
        ]}
      />
      <TextField form={refund} name="reason" label="Reason" required maxLength={255} hint="Kept with the refund for your accounts." placeholder="Damaged in transit" />
    </>
  );
}

interface RefundDialogProps {
  open: boolean;
  onClose: () => void;
  order: AdminOrderDetail;
  /** Suggested amount; null = everything that can be refunded. */
  amount: number | null;
  onChange: (order: AdminOrderDetail) => void;
}

export function RefundDialog({ open, onClose, order, amount, onChange }: RefundDialogProps) {
  const form = useAdminForm({
    initial: refundStart(order, amount, order.cancel_reason ?? ''),
    check: (values) => checkRefund(values, order),
    save: (values) => sendRefund(order, values),
    savedMessage: 'Refund recorded',
    warnUnsaved: false,
    onSaved: (updated) => {
      onChange(updated);
      onClose();
    },
  });
  return (
    <FormDialog open={open} onClose={onClose} title={`Refund #${order.order_number}`} description={order.has_digital ? 'A full refund also ends access to the e-books of this order. It cannot be undone.' : 'A refund cannot be undone.'} form={form} saveLabel={form.values.amount ? `Refund ${inr(form.values.amount)}` : 'Refund'}>
      <RefundFields form={form} order={order} />
    </FormDialog>
  );
}
