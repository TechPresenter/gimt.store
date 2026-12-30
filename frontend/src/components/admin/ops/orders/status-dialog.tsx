'use client';

import { SwitchField, TextareaField } from '@/components/admin/kit/form';
import { Alert } from '@/components/ui/alert';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { inr } from '@/lib/format';
import type { AdminOrderDetail } from '@/types/admin';
import type { OrderStatus } from '@/types/api';
import { FormDialog } from '../shared';

interface Step {
  button: string;
  title: string;
  text: (order: AdminOrderDetail) => string;
}

const isUnpaidCod = (order: AdminOrderDetail) => order.payment_method === 'cod' && order.payment_status === 'unpaid';

export const NEXT_STEP: Partial<Record<OrderStatus, Step>> = {
  processing: {
    button: 'Start processing',
    title: 'Start processing?',
    text: (order) => (order.invoice_number ? 'The customer can still cancel until the order is packed.' : 'The order gets its invoice number now. The customer can still cancel until it is packed.'),
  },
  packed: { button: 'Mark as packed', title: 'Order packed?', text: () => 'The customer can no longer cancel. Next, book a courier or add the tracking number.' },
  shipped: { button: 'Mark as shipped', title: 'Order shipped?', text: () => 'The order can no longer be cancelled.' },
  out_for_delivery: { button: 'Out for delivery', title: 'Out for delivery?', text: () => 'The customer knows that the parcel arrives today.' },
  delivered: {
    button: 'Mark as delivered',
    title: 'Order delivered?',
    text: (order) => (isUnpaidCod(order) ? `This also records ${inr(order.grand_total)} as received in cash.` : 'The return period starts today.'),
  },
  returned: { button: 'Mark as returned', title: 'Mark the whole order as returned?', text: () => 'Use this only when everything came back. Stock is not changed here; the returns below do that item by item.' },
};

interface StatusDialogProps {
  open: boolean;
  onClose: () => void;
  order: AdminOrderDetail;
  to: OrderStatus;
  onChange: (order: AdminOrderDetail) => void;
}

export function StatusDialog(props: StatusDialogProps) {
  return props.to === 'cancelled' ? <CancelDialog {...props} /> : <NextStepDialog {...props} />;
}

function NextStepDialog({ open, onClose, order, to, onChange }: StatusDialogProps) {
  const step = NEXT_STEP[to];
  const form = useAdminForm({
    initial: { message: '', notify: true },
    save: (values) => adminApi.post<AdminOrderDetail>(`/orders/${order.id}/status`, { status: to, ...values }),
    savedMessage: 'Order updated',
    warnUnsaved: false,
    onSaved: (updated) => {
      onChange(updated);
      onClose();
    },
  });
  if (!step) return null;
  return (
    <FormDialog open={open} onClose={onClose} title={step.title} description={step.text(order)} form={form} saveLabel={step.button} quick>
      <TextareaField form={form} name="message" label="Message to the customer" hint="Optional. Shown on the order page of the customer and in the e-mail." rows={2} max={300} />
      <SwitchField form={form} name="notify" label="Send an e-mail" hint={order.contact_email} />
    </FormDialog>
  );
}

function CancelDialog({ open, onClose, order, onChange }: StatusDialogProps) {
  const form = useAdminForm({
    initial: { reason: '' },
    check: (values) => (values.reason.trim() ? {} : { reason: 'Tell the customer why the order is cancelled.' }) as Record<string, string>,
    save: (values) => adminApi.post<AdminOrderDetail>(`/orders/${order.id}/cancel`, values),
    savedMessage: 'Order cancelled',
    warnUnsaved: false,
    onSaved: (updated) => {
      onChange(updated);
      onClose();
    },
  });
  return (
    <FormDialog open={open} onClose={onClose} title={`Cancel #${order.order_number}?`} description="The items go back into stock and the customer gets an e-mail. This cannot be undone." form={form} saveLabel="Cancel order" danger>
      {order.refundable_amount > 0 && <Alert tone="warning">{inr(order.refundable_amount)} was paid. Cancelling does not refund it; start the refund on this page afterwards.</Alert>}
      <TextareaField form={form} name="reason" label="Reason" required hint="The customer reads this." placeholder="The item is out of stock at our supplier" rows={3} max={255} />
    </FormDialog>
  );
}
