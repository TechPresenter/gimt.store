'use client';

import { useState, type FormEvent } from 'react';
import type { OrderDetail, OrderItem, ReturnRequest } from '@/types/api';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { api } from '@/lib/api-client';
import { inr } from '@/lib/format';
import { useSubmit } from '@/lib/use-api';

const CANCEL_REASONS = ['I ordered by mistake', 'I want to change the items or the address', 'I found a better price', 'Delivery takes too long', 'Another reason'];
const RETURN_REASONS = ['Damaged or defective', 'Wrong product received', 'Pages or parts are missing', 'Not as described', 'I do not need it any more', 'Another reason'];

interface CancelDialogProps {
  order: OrderDetail;
  open: boolean;
  onClose: () => void;
  onDone: (order: OrderDetail) => void;
}

export function CancelDialog({ order, open, onClose, onDone }: CancelDialogProps) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);
  const cancel = useSubmit(
    () => api.post<OrderDetail>(`/account/orders/${order.order_number}/cancel`, { reason }),
    (next) => {
      toast.success('Your order is cancelled');
      onDone(next);
    },
  );
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cancel this order?"
      size="sm"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={cancel.pending}>
            Keep order
          </Button>
          <Button
            variant="danger"
            loading={cancel.pending}
            onClick={() => {
              setMissing(!reason);
              if (reason) void cancel.run();
            }}
          >
            Cancel order
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {cancel.error && <Alert tone="error">{cancel.error.message}</Alert>}
        <p>
          All items of order {order.order_number} will be cancelled.
          {order.payment_status === 'paid' && ` We will refund ${inr(order.grand_total)} to the payment method you used.`}
        </p>
        <Field label="Why do you want to cancel?" error={missing && !reason ? 'Choose a reason.' : undefined} required>
          <Select options={CANCEL_REASONS} placeholder="Choose a reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

interface ReturnDialogProps {
  orderNumber: string;
  /** null = closed */
  item: OrderItem | null;
  onClose: () => void;
  onDone: () => void;
}

export function ReturnDialog({ orderNumber, item, onClose, onDone }: ReturnDialogProps) {
  return (
    <Modal open={!!item} onClose={onClose} title="Return a product" description={item?.name}>
      {item && <ReturnForm orderNumber={orderNumber} item={item} onDone={onDone} />}
    </Modal>
  );
}

function ReturnForm({ orderNumber, item, onDone }: { orderNumber: string; item: OrderItem; onDone: () => void }) {
  const toast = useToast();
  const left = item.returnable_qty;
  const [values, setValues] = useState({ qty: String(left), reason: '', details: '' });
  const [missing, setMissing] = useState(false);
  const send = useSubmit(
    () =>
      api.post<ReturnRequest>(`/account/orders/${orderNumber}/returns`, {
        order_item_id: item.id,
        qty: Number(values.qty),
        reason: values.reason,
        details: values.details.trim() || undefined,
      }),
    () => {
      toast.success('We have received your return request');
      onDone();
    },
  );
  const bind = (name: keyof typeof values) => ({ value: values[name], onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [name]: e.target.value })) });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMissing(!values.reason);
    if (values.reason) void send.run();
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {send.error && !Object.keys(send.fields).length && <Alert tone="error">{send.error.message}</Alert>}
      {left > 1 && (
        <Field label="How many?" error={send.fields.qty} required>
          <Select {...bind('qty')} options={Array.from({ length: left }, (_, i) => String(i + 1))} className="max-w-32" />
        </Field>
      )}
      <Field label="What is wrong?" error={missing && !values.reason ? 'Choose a reason.' : send.fields.reason} required>
        <Select {...bind('reason')} options={RETURN_REASONS} placeholder="Choose a reason" />
      </Field>
      <Field label="Tell us more (optional)" error={send.fields.details} hint="We check your request and send the pickup details by e-mail.">
        <Textarea {...bind('details')} maxLength={500} />
      </Field>
      <Button type="submit" full loading={send.pending}>
        Request return
      </Button>
    </form>
  );
}
