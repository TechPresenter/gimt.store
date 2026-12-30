import { Check, ExternalLink, Truck } from 'lucide-react';
import type { OrderEvent, OrderStatus, Shipment } from '@/types/api';
import { StatusBadge } from '@/components/ui/badge';
import { CopyButton } from '@/components/ui/copy-button';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { date, dateTime } from '@/lib/format';
import { ORDER_STATUS, orderSteps, SHIPMENT_STATUS } from '@/lib/order-status';

/** Steps from "Placed" to "Delivered": a line on wide screens, a column on phones. Nothing for cancelled or unpaid orders. */
export function OrderSteps({ status }: { status: OrderStatus }) {
  const steps = orderSteps(status);
  if (!steps) return null;
  return (
    <ol aria-label="Order progress" className="flex flex-col sm:flex-row">
      {steps.map((step, i) => {
        const next = steps[i + 1];
        return (
          <li key={step.status} aria-current={step.current ? 'step' : undefined} className="relative flex flex-1 items-center gap-3 pb-5 last:pb-0 sm:flex-col sm:gap-2 sm:pb-0 sm:text-center">
            {next && (
              <span aria-hidden className={cn('absolute top-7 bottom-0 left-[13px] w-0.5 sm:top-[13px] sm:right-0 sm:bottom-auto sm:left-1/2 sm:h-0.5 sm:w-full', next.done ? 'bg-mint' : 'bg-line')} />
            )}
            <span
              className={cn(
                'relative flex size-7 shrink-0 items-center justify-center rounded-full border-2',
                step.done ? 'border-mint bg-mint text-on-mint' : 'border-line bg-surface text-transparent',
                step.current && 'ring-4 ring-mint-soft',
              )}
            >
              <Check size={15} strokeWidth={3} aria-hidden />
            </span>
            <span className={cn('text-[13px] leading-tight', step.current ? 'font-bold text-ink-950' : step.done ? 'font-medium text-ink-900' : 'text-ink-500')}>
              {step.label}
              <span className="sr-only">{step.done ? ' (done)' : ' (to come)'}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

const EVENT_LABELS: Record<string, string> = {
  payment_failed: 'Payment failed',
  refund_due: 'Refund on its way',
  refund_started: 'Refund started',
  refund_completed: 'Refunded',
  return_requested: 'Return requested',
  return_approved: 'Return approved',
  return_rejected: 'Return not accepted',
  return_received: 'Return received',
  return_refunded: 'Return completed',
};
const sentence = (status: string) => status.charAt(0).toUpperCase() + status.slice(1).replaceAll('_', ' ');
const eventLabel = (status: string) => (status in ORDER_STATUS ? ORDER_STATUS[status as OrderStatus].label : (EVENT_LABELS[status] ?? sentence(status)));

/** Everything that happened, newest first. */
export function OrderTimeline({ events }: { events: OrderEvent[] }) {
  return (
    <ol className="space-y-0">
      {events.toReversed().map((event, i) => (
        <li key={`${event.created_at}-${event.status}-${i}`} className="relative flex gap-4 pb-5 last:pb-0 not-last:before:absolute not-last:before:top-4 not-last:before:bottom-0 not-last:before:left-[5px] not-last:before:w-0.5 not-last:before:bg-line">
          <span aria-hidden className={cn('relative mt-1 size-3 shrink-0 rounded-full', i === 0 ? 'bg-brand-600 ring-4 ring-brand-100' : 'bg-brand-200')} />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink-900">{eventLabel(event.status)}</p>
            {event.message && <p className="text-[13px]">{event.message}</p>}
            <time dateTime={event.created_at} className="text-xs text-ink-500">
              {dateTime(event.created_at)}
            </time>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ShipmentCard({ shipment }: { shipment: Shipment }) {
  const { courier, tracking_number, tracking_url, status, eta, delivered_at } = shipment;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-line bg-soft px-4 py-3">
      <Truck size={22} aria-hidden className="shrink-0 text-brand-600" />
      <div className="min-w-0 flex-1 basis-52">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-ink-900">
          {courier}
          <StatusBadge of={SHIPMENT_STATUS[status]} />
        </p>
        <p className="mt-0.5 flex flex-wrap items-center text-[13px]">
          Tracking number: <span className="ml-1 font-medium text-ink-900">{tracking_number}</span>
          <CopyButton text={tracking_number} />
        </p>
        <p className="text-[13px] text-ink-500">{delivered_at ? `Delivered on ${date(delivered_at)}` : eta ? `Expected by ${date(eta)}` : null}</p>
      </div>
      {tracking_url && (
        <SmartLink href={tracking_url} className="inline-flex min-h-10 items-center gap-1.5 text-[13px] font-semibold text-brand-700 hover:underline">
          Track with {courier}
          <ExternalLink size={15} aria-hidden />
        </SmartLink>
      )}
    </div>
  );
}
