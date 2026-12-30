'use client';

import { IndianRupee, Truck } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Form, FormField, SelectField } from '@/components/admin/kit/form';
import { DateInput, NumberInput } from '@/components/admin/kit/inputs';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { RadioCards } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { adminApi } from '@/lib/admin/api';
import { today } from '@/lib/admin/dates';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { inr, plural } from '@/lib/format';
import type { AdminOrderDetail, CourierDesk, CourierPartnerName, CourierRate } from '@/types/admin';

interface Values {
  partner: CourierPartnerName;
  weight_grams: number | null;
  length_cm: number | null;
  breadth_cm: number | null;
  height_cm: number | null;
}

/** So many couriers are shown at first; the cheapest come first. */
const SHOWN = 5;

interface BookingFormProps {
  order: AdminOrderDetail;
  desk: CourierDesk;
  onDesk: (desk: CourierDesk) => void;
  /** Nothing was booked; the refusal is kept with the order. */
  onRefused: () => void;
}

/** First the parcel, then the couriers that take it with their prices, then the booking. */
export function BookingForm({ order, desk: { partners, parcel }, onDesk, onRefused }: BookingFormProps) {
  const confirm = useConfirm();
  const toast = useToast();
  const [rates, setRates] = useState<CourierRate[] | null>(null);
  const [picked, setPicked] = useState(0);
  const [showAll, setShowAll] = useState(false);
  const [pickupDate, setPickupDate] = useState<string | null>(null);
  const { cod_amount, value, items_without_weight, ...size } = parcel;
  const ready = partners.filter(({ is_ready }) => is_ready);
  const form = useAdminForm<Values, CourierRate[]>({
    initial: { partner: ready[0]?.name ?? 'shiprocket', ...size },
    save: (values) => adminApi.post<CourierRate[]>(`/orders/${order.id}/courier/rates`, values),
    onSaved: (found) => {
      setRates(found);
      setPicked(0);
    },
    warnUnsaved: false,
  });
  const partner = ready.find(({ name }) => name === form.values.partner);
  // Prices for another parcel mean nothing.
  const offers = form.dirty || form.saving ? null : rates;
  const rate = offers?.[picked];

  const book = ({ courier_id, courier_name, price }: CourierRate, label: string, isTest: boolean) =>
    confirm({
      title: `Book ${courier_name}${price === null ? '' : ` for ${inr(price)}`}?`,
      text: [
        isTest ? 'Test mode: nobody comes and nothing is charged.' : `This is a real booking. ${label} charges ${price === null ? 'its price' : inr(price)} to your account and the courier comes to collect the parcel.`,
        cod_amount > 0 && `The customer pays the courier ${inr(cod_amount)} in cash.`,
        // A test leaves a real order as it is.
        order.status === 'processing' && !isTest && 'The order becomes packed, so the customer can no longer cancel it.',
      ]
        .filter(Boolean)
        .join(' '),
      confirmLabel: isTest ? 'Book as a test' : 'Book courier',
      run: () =>
        adminApi.post<CourierDesk>(`/orders/${order.id}/courier/book`, { ...form.values, courier_id, pickup_date: pickupDate }).then(
          (desk) => {
            if (desk.bookings[0]?.status !== 'unclear') toast.success('Courier booked');
            onDesk(desk);
          },
          (error: unknown) => {
            onRefused();
            throw error;
          },
        ),
    });

  return (
    <div className="grid gap-4 p-4">
      <Form form={form} className="grid gap-4">
        {ready.length > 1 && <SelectField form={form} name="partner" label="Shipping partner" options={ready.map(({ name, label, is_test }) => ({ value: name, label: is_test ? `${label} (test mode)` : label }))} />}
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <FormField form={form} name="weight_grams" label="Weight" required hint={items_without_weight > 0 ? `${plural(items_without_weight, 'product')} without a weight: please check.` : undefined}>
            {(f) => <NumberInput {...f} unit="g" />}
          </FormField>
          <FormField form={form} name="length_cm" label="Length" required>
            {(f) => <NumberInput {...f} unit="cm" />}
          </FormField>
          <FormField form={form} name="breadth_cm" label="Width" required>
            {(f) => <NumberInput {...f} unit="cm" />}
          </FormField>
          <FormField form={form} name="height_cm" label="Height" required>
            {(f) => <NumberInput {...f} unit="cm" />}
          </FormField>
        </div>
        {partner?.is_test && <Alert tone="warning">{partner.label} is in test mode: nobody collects this parcel.</Alert>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          <Button type="submit" variant={offers ? 'outline' : 'primary'} icon={<IndianRupee size={16} />} loading={form.saving}>
            Show couriers and prices
          </Button>
          <p className="text-[13px] text-ink-500">{[ready.length === 1 && partner?.label, cod_amount > 0 ? `${inr(cod_amount)} to collect in cash` : 'Already paid', `goods worth ${inr(value)}`].filter(Boolean).join(' · ')}</p>
        </div>
      </Form>
      {offers && !offers.length && (
        <Alert tone="warning" title="No courier takes this parcel">
          Try another partner, or check the weight, the size and the pincode{order.address && ` ${order.address.pincode}`}.
        </Alert>
      )}
      {offers && rate && partner && (
        <div className="grid gap-4 border-t border-line pt-4">
          <RadioCards
            legend="Courier"
            className="gap-2"
            value={String(picked)}
            onChange={(next) => setPicked(Number(next))}
            options={offers.slice(0, showAll ? undefined : SHOWN).map(({ courier_name, price, days, note }, i) => ({
              value: String(i),
              title: courier_name,
              description: [days !== null && plural(days, 'day'), note].filter(Boolean).join(' · '),
              aside: price === null ? <span className="font-normal text-ink-500">No price</span> : inr(price),
            }))}
          />
          {!showAll && offers.length > SHOWN && (
            <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setShowAll(true)}>
              Show all {offers.length}
            </Button>
          )}
          <div className="flex flex-wrap items-end justify-between gap-4">
            {/* Shadowfax comes by itself. */}
            {partner.name !== 'shadowfax' && (
              <Field label="Pickup day" hint="Empty = the next possible day." className="w-full sm:w-60">
                <DateInput value={pickupDate} onChange={setPickupDate} min={today()} />
              </Field>
            )}
            <Button icon={<Truck size={17} />} onClick={() => void book(rate, partner.label, partner.is_test)}>
              Book this courier
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
