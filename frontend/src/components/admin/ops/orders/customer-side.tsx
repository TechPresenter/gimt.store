'use client';

import { Lock, MapPin } from 'lucide-react';
import Link from 'next/link';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Form, TextareaField } from '@/components/admin/kit/form';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { cn } from '@/lib/cn';
import { dateTime, inr, plural } from '@/lib/format';
import { RETURN_STATUS } from '@/lib/order-status';
import { STATUS_SETS } from '@/lib/admin/status';
import { readablePhone } from '@/lib/phone';
import type { AdminOrderDetail } from '@/types/admin';
import type { OrderAddress } from '@/types/api';
import { ContactButtons, Facts, linkClass, Person } from '../shared';

const addressLines = (a: OrderAddress) => [a.line1, a.line2, a.landmark, `${a.city}, ${a.state} ${a.pincode}`].filter(Boolean) as string[];

export function CustomerCard({ order }: { order: AdminOrderDetail }) {
  const { can } = useAdmin();
  const { customer, address } = order;
  return (
    <ChartCard title="Customer">
      <div className="grid gap-4">
        <Person
          name={customer.name}
          avatar={customer.avatar}
          size={44}
          href={can('customers') && `/admin/customers/${customer.id}`}
          note={
            <Link href={`/admin/orders?q=${encodeURIComponent(customer.email)}`} className={linkClass}>
              {plural(customer.order_count, 'order')}, {inr(customer.total_spent)} spent
            </Link>
          }
        />
        <Facts
          rows={[
            ['Contact', order.contact_name !== customer.name && order.contact_name],
            ['E-mail', <span key="email" className="break-all">{order.contact_email}</span>],
            ['Phone', readablePhone(order.contact_phone)],
            ['Business', order.business_name],
            ['GSTIN', order.gstin],
          ].map(([label, value]) => [label as string, value || null])}
        />
        <ContactButtons email={order.contact_email} phone={order.contact_phone} subject={`Your order ${order.order_number}`} />
        {order.customer_note && (
          <div className="rounded-xl bg-amber-soft px-3.5 py-2.5 text-sm text-ink-900">
            <p className="font-semibold">Note from the customer</p>
            <p className="mt-0.5 whitespace-pre-line">{order.customer_note}</p>
          </div>
        )}
        <div className="border-t border-line pt-3.5 text-sm">
          <p className="mb-1 flex items-center justify-between gap-2 font-semibold text-ink-900">
            <span className="flex items-center gap-1.5">
              <MapPin size={16} aria-hidden className="text-brand-600" /> {address ? 'Deliver to' : 'Delivery'}
            </span>
            {address && <CopyButton text={[address.name, ...addressLines(address), readablePhone(address.phone)].join('\n')} label="Copy" className="-my-1" />}
          </p>
          {address ? (
            <address className="leading-relaxed not-italic">
              <b className="font-medium text-ink-900">{address.name}</b>
              {addressLines(address).map((line) => (
                <span key={line} className="block">
                  {line}
                </span>
              ))}
              {readablePhone(address.phone)}
            </address>
          ) : (
            <p>Only digital products: the customer finds them in the online library.</p>
          )}
        </div>
      </div>
    </ChartCard>
  );
}

export function NoteCard({ order, onChange }: { order: AdminOrderDetail; onChange: (order: AdminOrderDetail) => void }) {
  const { can } = useAdmin();
  const canEdit = can('orders', 'edit');
  const form = useAdminForm({
    initial: { admin_note: order.admin_note ?? '' },
    save: (values) => adminApi.patch<AdminOrderDetail>(`/orders/${order.id}`, values),
    savedMessage: 'Note saved',
    onSaved: onChange,
  });
  if (!canEdit && !order.admin_note) return null;
  return (
    <ChartCard title="Internal note">
      {canEdit ? (
        <Form form={form} className="grid gap-3">
          <TextareaField form={form} name="admin_note" label={<span className="sr-only">Internal note</span>} placeholder="Customer asked for delivery after 5 pm" rows={3} />
          {form.dirty && (
            <Button type="submit" size="sm" loading={form.saving} className="justify-self-end">
              Save note
            </Button>
          )}
        </Form>
      ) : (
        <p className="text-sm whitespace-pre-line text-ink-900">{order.admin_note}</p>
      )}
    </ChartCard>
  );
}

const OTHER_EVENTS: Record<string, string> = {
  payment_failed: 'Payment failed',
  refund_due: 'Refund due',
  refund_started: 'Refund started',
  refund_completed: 'Refund completed',
  refund_failed: 'Refund failed',
};

function eventLabel(status: string): string {
  if (status in STATUS_SETS.order) return STATUS_SETS.order[status as keyof typeof STATUS_SETS.order].label;
  const ofReturn = /^return_(\w+)$/.exec(status)?.[1];
  if (ofReturn && ofReturn in RETURN_STATUS) return `Return ${RETURN_STATUS[ofReturn as keyof typeof RETURN_STATUS].label.toLowerCase()}`;
  return OTHER_EVENTS[status] ?? status.replaceAll('_', ' ').replace(/^./, (letter) => letter.toUpperCase());
}

export function Timeline({ order }: { order: AdminOrderDetail }) {
  const events = order.timeline.toReversed();
  return (
    <ChartCard title="Timeline">
      <ol>
        {events.map((event, i) => (
          <li key={`${event.status}${event.created_at}${i}`} className="relative flex gap-3 pb-4 last:pb-0">
            {i < events.length - 1 && <span aria-hidden className="absolute top-4 bottom-0 left-[5px] w-px bg-line" />}
            <span aria-hidden className={cn('mt-1.5 size-[11px] shrink-0 rounded-full border-2', i ? 'border-brand-300 bg-surface' : 'border-brand-600 bg-brand-600')} />
            <div className="min-w-0 text-sm">
              <p className="flex flex-wrap items-center gap-x-2 font-semibold text-ink-900">
                {eventLabel(event.status)}
                {!event.is_public && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-tile-7 px-1.5 py-0.5 text-[11px] font-medium text-ink-600">
                    <Lock size={11} aria-hidden /> Internal
                  </span>
                )}
              </p>
              {event.message && <p className="break-words">{event.message}</p>}
              <p className="mt-0.5 text-xs text-ink-500">
                {dateTime(event.created_at)}
                {event.by && ` · ${event.by}`}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </ChartCard>
  );
}
