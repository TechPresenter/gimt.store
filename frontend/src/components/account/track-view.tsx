'use client';

import { PackageSearch, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { TrackingResult } from '@/types/api';
import { useAuth } from '@/components/providers/auth';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { MediaImage } from '@/components/ui/media-image';
import { SmartLink } from '@/components/ui/smart-link';
import { api } from '@/lib/api-client';
import { date, inr } from '@/lib/format';
import { ORDER_STATUS, PAYMENT_METHOD } from '@/lib/order-status';
import { normalizePhone } from '@/lib/phone';
import { routes } from '@/lib/urls';
import { useSubmit } from '@/lib/use-api';
import { useFields, useFocusInvalid } from '@/lib/use-fields';
import { isEmail, isRequired, validate } from '@/lib/validation';
import { OrderSteps, OrderTimeline, ShipmentCard } from './order-progress';

function Result({ order }: { order: TrackingResult }) {
  const status = ORDER_STATUS[order.status];
  return (
    <div className="animate-fade-up space-y-5">
      <Card>
        <CardHeader
          title={
            <span className="flex flex-wrap items-center gap-2 text-lg">
              Order {order.order_number}
              <StatusBadge of={status} />
            </span>
          }
          description={`Placed on ${date(order.created_at)}${order.ship_city ? ` · Going to ${order.ship_city}` : ''}`}
          className="mb-6"
        />
        <OrderSteps status={order.status} />
        <p className="mt-5 font-medium text-ink-900 sm:text-center">{status.text}</p>
        {order.shipments.map((shipment) => (
          <div key={shipment.id} className="mt-4">
            <ShipmentCard shipment={shipment} />
          </div>
        ))}
      </Card>
      <div className="grid items-start gap-5 md:grid-cols-2">
        <Card>
          <CardHeader title="Order history" />
          <OrderTimeline events={order.events} />
        </Card>
        <Card>
          <CardHeader title="Items" description={`${inr(order.grand_total)} · ${PAYMENT_METHOD[order.payment_method]}`} />
          <ul className="divide-y divide-line">
            {order.items.map((item, i) => (
              <li key={i} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <MediaImage src={item.image} alt="" width={52} height={52} className="size-13 shrink-0 rounded-lg border border-line object-contain p-1" />
                <span className="min-w-0 flex-1 text-[13px] font-semibold text-ink-900">{item.name}</span>
                <span className="shrink-0 text-[13px] text-ink-500">× {item.qty}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

const readContact = (typed: string) => (typed.includes('@') ? typed.trim() : normalizePhone(typed));

export function TrackView({ orderNumber }: { orderNumber: string }) {
  const { user } = useAuth();
  const { form, ready, values, text } = useFields({ order_number: orderNumber, contact: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [order, setOrder] = useState<TrackingResult | null>(null);
  const track = useSubmit(() => api.post<TrackingResult>('/orders/track', { order_number: values.order_number.trim(), contact: readContact(values.contact) }), setOrder);
  useFocusInvalid(form, errors, track.error);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validate(values, {
      order_number: isRequired('your order number'),
      // The server also knows a foreign number without its country code.
      contact: (contact) => (contact.includes('@') ? isEmail(contact) : contact.replace(/\D/g, '').length < 6 ? 'Enter the mobile number or e-mail address of the order.' : null),
    });
    setErrors(found);
    if (Object.keys(found).length) return;
    setOrder(null);
    void track.run();
  }

  const fieldErrors = { ...track.fields, ...errors };
  return (
    <div data-clarity-mask="true" className="mx-auto max-w-4xl space-y-6">
      <div className="text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-brand-100 text-brand-600">
          <PackageSearch size={30} aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl sm:text-[30px]">Track your order</h1>
        <p className="mt-1.5">Enter your order number and the mobile number or e-mail address used for the order.</p>
      </div>
      <Card>
        <form ref={form} method="post" onSubmit={onSubmit} noValidate className="grid items-start gap-4 md:grid-cols-[1fr_1fr_auto]">
          <Field label="Order number" error={fieldErrors.order_number} required>
            <Input {...text('order_number')} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="In your confirmation e-mail" />
          </Field>
          <Field label="Mobile number or e-mail" error={fieldErrors.contact} required>
            <PhoneInput {...text('contact')} orEmail maxLength={190} autoComplete="email" placeholder="Number or e-mail" />
          </Field>
          <Button type="submit" disabled={!ready} loading={track.pending} icon={<Search size={17} aria-hidden />} className="min-h-11 md:mt-[26px]">
            Track order
          </Button>
        </form>
        <p className="mt-4 text-[13px] text-ink-500">
          {user ? 'All your orders are also in ' : 'Have an account? See all your orders in '}
          <SmartLink href={routes.orders} className="font-semibold text-brand-700 hover:underline">
            My orders
          </SmartLink>
          .
        </p>
      </Card>
      {track.error && !Object.keys(track.fields).length && (
        <Alert tone="error" title={track.error.status === 404 ? 'No order found' : undefined}>
          {track.error.message}
        </Alert>
      )}
      {order && <Result order={order} />}
    </div>
  );
}
