'use client';

import { Check, ChevronDown, FileText, PackageCheck, Printer, Undo2 } from 'lucide-react';
import { usePanel } from '@/components/admin/kit/slide-over';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Alert } from '@/components/ui/alert';
import { Button, buttonClass } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dropdown } from '@/components/ui/dropdown';
import { STATUS_SETS } from '@/lib/admin/status';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import { dateTime, inr } from '@/lib/format';
import { orderSteps, PAYMENT_METHOD } from '@/lib/order-status';
import type { AdminOrderDetail, CourierDesk } from '@/types/admin';
import type { OrderStatus } from '@/types/api';
import { isOpenBooking } from '../couriers';
import { CustomerCard, NoteCard, Timeline } from './customer-side';
import { ItemsCard } from './items-card';
import { PaymentCard } from './payment-card';
import { RefundDialog } from './refund-dialog';
import { OrderReturns } from './order-returns';
import { ShipmentCard } from './shipment-card';
import { NEXT_STEP, StatusDialog } from './status-dialog';

export interface OrderProps {
  order: AdminOrderDetail;
  onChange: (order: AdminOrderDetail) => void;
  reload: () => void;
}

/** Money the customer should get back: all of it after a cancellation, or a second payment for the same order. */
const owedOf = (order: AdminOrderDetail) => (order.status === 'cancelled' ? order.refundable_amount : Math.max(0, Math.round((order.refundable_amount - (order.grand_total - order.refunded_total)) * 100) / 100));

export function OrderDesk({ order, onChange, reload }: OrderProps) {
  const { can, refresh } = useAdmin();
  const canEdit = can('orders', 'edit');
  const step = usePanel<OrderStatus>();
  const refund = usePanel<number>();
  const canRefund = can('payments', 'edit') && order.refundable_amount > 0;
  const next = order.next_statuses.find((status) => status !== 'cancelled');
  const canCancel = order.next_statuses.includes('cancelled');
  const owed = owedOf(order);
  const steps = order.address && orderSteps(order.status);
  const courier = useAdminData<CourierDesk>(order.address && `/orders/${order.id}/courier`);
  const hasParcel = order.shipments.length > 0 || !!courier.data?.bookings.length;

  function changed(updated: AdminOrderDetail) {
    onChange(updated);
    // Whether a courier can be booked depends on the status.
    courier.reload();
    refresh();
  }

  return (
    <>
      <PageHeader
        title={`#${order.order_number}`}
        crumbs={[{ label: 'Orders', href: '/admin/orders' }]}
        description={`Placed on ${dateTime(order.created_at)} · ${PAYMENT_METHOD[order.payment_method]}`}
        badge={
          <span className="flex gap-1.5">
            <StatusPill set="order" value={order.status} />
            <StatusPill set="payment" value={order.payment_status} />
          </span>
        }
        actions={
          <>
            <Dropdown
              align="end"
              triggerClass={buttonClass({ variant: 'outline' })}
              trigger={
                <>
                  <Printer size={17} aria-hidden /> Print <ChevronDown size={16} aria-hidden />
                </>
              }
              items={[
                { label: order.invoice_number ? 'Invoice' : 'Invoice (after processing starts)', icon: <FileText size={17} />, href: `/admin/orders/${order.id}/invoice`, disabled: !order.invoice_number },
                { label: 'Packing slip', icon: <PackageCheck size={17} />, href: `/admin/orders/${order.id}/packing-slip`, disabled: !order.address },
              ]}
            />
            {canEdit && canCancel && (
              <Button variant="outline" onClick={() => step.show('cancelled')}>
                Cancel order
              </Button>
            )}
            {canEdit && next && (next !== 'shipped' || !order.address) && (
              <Button variant={next === 'returned' ? 'outline' : 'primary'} icon={next === 'returned' ? <Undo2 size={17} /> : <Check size={17} />} onClick={() => step.show(next)}>
                {NEXT_STEP[next]?.button ?? STATUS_SETS.order[next].label}
              </Button>
            )}
            {canEdit && next === 'shipped' && order.address && !courier.data?.bookings.some(isOpenBooking) && <Button href="#shipment">Add shipment</Button>}
          </>
        }
      />

      <div className="grid gap-4">
        {order.status === 'cancelled' && (
          <Alert tone="error" title="This order was cancelled">
            {order.cancel_reason}
          </Alert>
        )}
        {owed > 0 && (
          <Alert
            tone="warning"
            title={`${inr(owed)} is still to be refunded`}
            action={
              canRefund && (
                <Button size="sm" onClick={() => refund.show(owed)}>
                  Refund
                </Button>
              )
            }
          >
            {order.status === 'cancelled' ? 'The customer paid before the order was cancelled. Refunds do not start by themselves.' : 'The customer paid more than this order costs.'}
          </Alert>
        )}
        {steps && <Progress steps={steps} />}

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
          <div className="grid min-w-0 gap-4">
            <ItemsCard order={order} />
            {order.address && (order.status !== 'cancelled' || hasParcel) && <ShipmentCard order={order} courier={courier} onChange={changed} reload={reload} />}
            <OrderReturns order={order} reload={reload} />
            <PaymentCard order={order} reload={reload} onRefund={canRefund ? () => refund.show(null) : undefined} />
          </div>
          <div className="grid min-w-0 gap-4 md:max-xl:grid-cols-2">
            <CustomerCard order={order} />
            <NoteCard order={order} onChange={onChange} />
            <Timeline order={order} />
          </div>
        </div>
      </div>

      {step.item && <StatusDialog key={`step-${step.key}`} open={step.open} onClose={step.close} order={order} to={step.item} onChange={changed} />}
      <RefundDialog key={`refund-${refund.key}`} open={refund.open} onClose={refund.close} order={order} amount={refund.item} onChange={changed} />
    </>
  );
}

function Progress({ steps }: { steps: NonNullable<ReturnType<typeof orderSteps>> }) {
  return (
    <Card className="max-sm:p-4">
      <ol className="flex" aria-label="Progress">
        {steps.map((step, i) => (
          <li key={step.status} aria-current={step.current ? 'step' : undefined} className="relative flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center">
            {i > 0 && <span aria-hidden className={cn('absolute top-3.5 right-1/2 h-0.5 w-full', step.done ? 'bg-brand-600' : 'bg-line')} />}
            <span className={cn('relative z-1 flex size-7.5 items-center justify-center rounded-full border-2 text-xs font-bold', step.done ? 'border-brand-600 bg-brand-600 text-on-brand' : 'border-line bg-surface text-ink-500')}>
              {step.done ? <Check size={15} strokeWidth={3} aria-hidden /> : i + 1}
            </span>
            <span className={cn('text-[11px] leading-tight sm:text-[13px]', step.current ? 'font-semibold text-brand-700' : step.done ? 'text-ink-900' : 'text-ink-500')}>{step.label}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
