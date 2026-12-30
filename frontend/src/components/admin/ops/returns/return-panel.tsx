'use client';

import { useState, type ReactNode } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Form } from '@/components/admin/kit/form';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { errorMessage } from '@/lib/api-client';
import { dateTime, inr } from '@/lib/format';
import { RETURN_STATUS } from '@/lib/order-status';
import type { AdminOrderDetail, AdminReturnRow } from '@/types/admin';
import type { ReturnRequest } from '@/types/api';
import { useOrderId } from '../orders/order-page';
import { checkRefund, RefundFields, refundStart, sendRefund } from '../orders/refund-dialog';
import { Facts, OrderLink } from '../shared';

type Status = ReturnRequest['status'];

export const canDecide = (status: Status) => status === 'requested' || status === 'approved' || status === 'received';

interface ReturnPanelProps {
  open: boolean;
  onClose: () => void;
  item: AdminReturnRow;
  /** The order when the page already has it. */
  order?: AdminOrderDetail;
  onDone: () => void;
}

/** One return request: what the customer wrote and the next decision. */
export function ReturnPanel({ open, onClose, item, order, onDone }: ReturnPanelProps) {
  const { can, refresh } = useAdmin();
  const toast = useToast();

  function finish(message: string) {
    toast.success(message);
    onDone();
    refresh();
    onClose();
  }
  async function save(status: Status, more: { admin_note?: string; restock?: boolean } = {}) {
    await adminApi.post<AdminReturnRow>(`/returns/${item.id}`, { status, ...more });
    finish(status === 'refunded' ? 'Return completed' : `Return ${RETURN_STATUS[status].label.toLowerCase()}`);
  }

  return (
    <SlideOver open={open} onClose={onClose} title="Return request" description={`#${item.order_number} · ${item.customer_name}`}>
      <div className="grid gap-5">
        <div className="flex items-start justify-between gap-3">
          <p className="font-semibold text-ink-900">
            {item.qty} × {item.item_name}
          </p>
          <StatusPill set="return" value={item.status} />
        </div>
        <Facts
          rows={[
            ['Order', <OrderLink key="order" number={item.order_number} id={order?.id} />],
            ['Requested', dateTime(item.created_at)],
            ['Reason', item.reason],
            ['Value of the items', inr(item.refund_value)],
          ]}
        />
        {item.details && <blockquote className="rounded-xl bg-soft px-4 py-3 text-sm whitespace-pre-line text-ink-900">{item.details}</blockquote>}
        {!can('orders', 'edit') || !canDecide(item.status) ? (
          item.admin_note && <Facts rows={[['Message to the customer', item.admin_note]]} />
        ) : item.status === 'received' ? (
          <RefundStep item={item} order={order} save={save} onRefunded={() => finish('Refund recorded')} />
        ) : (
          <Decision item={item} save={save} />
        )}
      </div>
    </SlideOver>
  );
}

type Save = (status: Status, more?: { admin_note?: string; restock?: boolean }) => Promise<void>;

function Decision({ item, save }: { item: AdminReturnRow; save: Save }) {
  const toast = useToast();
  const arrived = item.status === 'approved';
  const [note, setNote] = useState(item.admin_note ?? '');
  const [restock, setRestock] = useState(!/damag|defect/i.test(item.reason));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState<Status | null>(null);

  async function decide(status: Status) {
    // The message of the approval is still in the field, and it would go out as the reason.
    if (status === 'rejected' && (!note.trim() || note === item.admin_note)) return setError('Tell the customer why the return is not accepted.');
    setBusy(status);
    await save(status, { admin_note: note, restock: status === 'received' && restock }).catch((cause: unknown) => toast.error(errorMessage(cause)));
    setBusy(null);
  }

  return (
    <div className="grid gap-4 border-t border-line pt-5">
      {arrived && <Switch label={`Put ${item.qty === 1 ? 'the item' : `${item.qty} items`} back in stock`} hint="Switch this off for damaged or used items." checked={restock} onChange={setRestock} disabled={!!busy} />}
      <Field label="Message to the customer" error={error} hint={arrived ? 'Optional.' : 'For example the address for the parcel, or why the return is not accepted.'}>
        <Textarea
          rows={3}
          maxLength={500}
          value={note}
          disabled={!!busy}
          onChange={(e) => {
            setNote(e.target.value);
            setError(undefined);
          }}
        />
      </Field>
      <div className="flex flex-wrap gap-3">
        <Button loading={busy === (arrived ? 'received' : 'approved')} disabled={!!busy} onClick={() => void decide(arrived ? 'received' : 'approved')}>
          {arrived ? 'Parcel received' : 'Approve return'}
        </Button>
        <Button variant="outline" loading={busy === 'rejected'} disabled={!!busy} onClick={() => void decide('rejected')}>
          Reject
        </Button>
      </div>
    </div>
  );
}

const Box = ({ children }: { children: ReactNode }) => <div className="border-t border-line pt-5">{children}</div>;

function RefundStep({ item, order, save, onRefunded }: { item: AdminReturnRow; order?: AdminOrderDetail; save: Save; onRefunded: () => void }) {
  const { can } = useAdmin();
  const { id } = useOrderId(order ? null : item.order_number);
  const loaded = useAdminData<AdminOrderDetail>(!order && id ? `/orders/${id}` : null);
  const canRefund = can('payments', 'edit');

  if (!canRefund) {
    return (
      <Box>
        <Alert tone="info" title="Waiting for the refund" action={<CloseReturn item={item} save={save} />}>
          A colleague from accounts sends the money. Then complete the return here.
        </Alert>
      </Box>
    );
  }
  const formOf = (data: AdminOrderDetail) => <RefundForm item={item} order={data} save={save} onRefunded={onRefunded} />;
  return <Box>{order ? formOf(order) : <Loaded of={loaded}>{formOf}</Loaded>}</Box>;
}

/** For money that has already gone back; the API checks that there is such a refund. */
function CloseReturn({ item, save }: { item: AdminReturnRow; save: Save }) {
  const confirm = useConfirm();
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => void confirm({ title: 'Complete this return?', text: `Use this when the money for #${item.order_number} was refunded earlier. No new refund is made.`, confirmLabel: 'Complete return', run: () => save('refunded') })}
    >
      Already refunded
    </Button>
  );
}

function RefundForm({ item, order, save, onRefunded }: { item: AdminReturnRow; order: AdminOrderDetail; save: Save; onRefunded: () => void }) {
  const form = useAdminForm({
    initial: refundStart(order, item.refund_value, `Return: ${item.reason}`),
    check: (values) => checkRefund(values, order),
    save: (values) => sendRefund(order, values, item.id),
    onSaved: onRefunded,
    warnUnsaved: false,
  });
  if (order.refunds.some((refund) => refund.return_id === item.id && refund.status === 'pending')) {
    return (
      <Alert tone="info" title="The refund is on its way">
        This return completes itself when Cashfree has confirmed the refund.
      </Alert>
    );
  }
  if (!order.refundable_amount) {
    return (
      <Alert tone="info" title="Everything is already refunded" action={<CloseReturn item={item} save={save} />}>
        Nothing is left to refund on this order.
      </Alert>
    );
  }
  return (
    <Form form={form}>
      <h3 className="mb-3 text-base">Refund the customer</h3>
      <div className="grid gap-4">
        <RefundFields form={form} order={order} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="submit" loading={form.saving}>
            {form.values.amount ? `Refund ${inr(form.values.amount)} and complete` : 'Refund and complete'}
          </Button>
          <CloseReturn item={item} save={save} />
        </div>
      </div>
    </Form>
  );
}
