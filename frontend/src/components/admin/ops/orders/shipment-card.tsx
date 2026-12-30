'use client';

import { ChevronDown, ExternalLink, RefreshCw, Truck } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Form, FormField, TextField } from '@/components/admin/kit/form';
import { DateInput } from '@/components/admin/kit/inputs';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { adminApi } from '@/lib/admin/api';
import { today } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import type { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { date, dateTime } from '@/lib/format';
import type { AdminOrderDetail, CourierDesk } from '@/types/admin';
import type { Shipment } from '@/types/api';
import { COURIER_NAMES, isOpenBooking, trackingUrlOf } from '../couriers';
import { linkClass } from '../shared';
import { ShipmentStatus } from '../shipping/shipment-status';
import { BookingCard } from './booking-card';
import { BookingForm } from './booking-form';
import type { OrderProps } from './order-desk';

const WAITING: Partial<Record<AdminOrderDetail['status'], string>> = {
  pending_payment: 'The order waits for its payment. Do not ship it yet.',
  placed: 'Start processing the order first. Then book a courier or add a tracking number here.',
  processing: 'Pack the order first. Then add the tracking number here.',
};

const WAYS = [
  { value: 'book', label: 'Book a courier' },
  { value: 'hand', label: 'Enter by hand' },
];

/** The shop asks the partner about an unclear booking after a minute; the page looks for the answer. */
const LOOK_AGAIN = 30_000;

interface ShipmentCardProps extends OrderProps {
  courier: ReturnType<typeof useAdminData<CourierDesk>>;
}

export function ShipmentCard({ order, courier, onChange, reload }: ShipmentCardProps) {
  const { can, refresh } = useAdmin();
  const { data: desk, error, reloadQuietly } = courier;
  const canEdit = can('orders', 'edit');
  const bookings = desk?.bookings ?? [];
  const [latest, ...earlier] = bookings;
  const open = bookings.find(isOpenBooking);
  const isUnclear = open?.status === 'booking' || open?.status === 'unclear';
  const isPreparing = order.status === 'processing' || order.status === 'packed';
  const isLoading = isPreparing && !desk && !error;
  const canBook = canEdit && !!desk?.can_book;
  const canShip = canEdit && order.status === 'packed' && !open && !isLoading;

  useEffect(() => {
    if (!isUnclear) return;
    const timer = setTimeout(reloadQuietly, LOOK_AGAIN);
    return () => clearTimeout(timer);
  }, [isUnclear, desk, reloadQuietly]);

  function deskChanged(next: CourierDesk) {
    courier.setData(next);
    reload();
    refresh();
  }
  function reloadBoth() {
    courier.reload();
    reload();
  }

  const status = (shipment: Shipment) => <ShipmentStatus shipment={{ ...shipment, order_number: order.order_number }} orderStatus={order.status} cod={order.payment_method === 'cod' && order.payment_status === 'unpaid'} onDone={reloadBoth} />;
  const shipmentOf = (awb: string | null) => order.shipments.find((shipment) => shipment.tracking_number === awb);
  const byHand = order.shipments.filter((shipment) => !bookings.some(({ awb }) => awb === shipment.tracking_number));
  const card = (booking: CourierDesk['bookings'][number]) => {
    const shipment = shipmentOf(booking.awb);
    return <BookingCard key={booking.id} booking={booking} canEdit={canEdit} onDesk={deskChanged} shipment={shipment && status(shipment)} />;
  };
  const bookingForm = canBook && desk && <BookingForm order={order} desk={desk} onDesk={deskChanged} onRefused={reloadBoth} />;
  const shipForm = canShip && <ShipForm order={order} onChange={onChange} />;

  return (
    <ChartCard title="Shipment" className="scroll-mt-20" flush>
      <div id="shipment" className="scroll-mt-32 border-t border-line">
        {byHand.map((shipment) => (
          <div key={shipment.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3 text-sm last:border-0">
            <div className="min-w-0">
              <p className="font-semibold text-ink-900">
                {shipment.courier} · {shipment.tracking_number}
              </p>
              <p className="text-xs text-ink-500">
                {[shipment.shipped_at && `Shipped ${dateTime(shipment.shipped_at)}`, shipment.delivered_at ? `delivered ${dateTime(shipment.delivered_at)}` : shipment.eta && `expected ${date(shipment.eta)}`].filter(Boolean).join(', ')}
              </p>
              {shipment.tracking_url && (
                <a href={shipment.tracking_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
                  Track the parcel <ExternalLink size={14} aria-hidden />
                </a>
              )}
            </div>
            {status(shipment)}
          </div>
        ))}
        {latest && card(latest)}
        {earlier.length > 0 && (
          <details className="group border-b border-line last:border-0">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 text-sm font-semibold text-brand-700 hover:bg-soft [&::-webkit-details-marker]:hidden">
              Earlier bookings ({earlier.length}) <ChevronDown size={16} aria-hidden className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="border-t border-line">{earlier.map(card)}</div>
          </details>
        )}
        {error && (
          <Alert
            tone="warning"
            title="Courier bookings could not be loaded"
            className="m-4"
            action={
              <Button size="sm" variant="outline" icon={<RefreshCw size={15} />} onClick={courier.reload}>
                Try again
              </Button>
            }
          >
            {error.message}
          </Alert>
        )}
        {canShip && order.shipments.length > 0 && (
          <Alert tone="warning" title="The parcel came back" className="m-4 mb-0">
            Agree with the customer what to do. Send it again below, or cancel the order: the items go back into stock and you can refund the payment.
          </Alert>
        )}
        {isLoading && <Skeleton className="m-4 h-24 rounded-xl" />}
        {bookingForm && shipForm ? (
          <Tabs defaultValue="book" className="pt-4">
            <TabList look="switch" label="How to send the parcel" tabs={WAYS} className="mx-4" />
            <TabPanel value="book">{bookingForm}</TabPanel>
            <TabPanel value="hand">{shipForm}</TabPanel>
          </Tabs>
        ) : (
          bookingForm || shipForm
        )}
        {!order.shipments.length && !bookings.length && !bookingForm && !shipForm && !isLoading && <p className="px-4 py-3.5 text-sm">{WAITING[order.status] ?? 'No courier or tracking number was recorded for this order.'}</p>}
        {canEdit && isPreparing && desk?.reason && !open && (
          <p className="border-t border-line px-4 py-3 text-[13px] text-ink-500">
            {can('settings') && !desk.partners.some(({ is_ready }) => is_ready) ? (
              <>
                <Link href="/admin/shipping/partners" className={linkClass}>
                  Set up a shipping partner
                </Link>{' '}
                to book couriers here.
              </>
            ) : (
              desk.reason
            )}
          </p>
        )}
      </div>
    </ChartCard>
  );
}

function ShipForm({ order, onChange }: Pick<OrderProps, 'order' | 'onChange'>) {
  const form = useAdminForm({
    initial: { courier: '', tracking_number: '', tracking_url: '', eta: null as string | null },
    check: (values) => ({
      ...(values.courier.trim() ? {} : { courier: 'Choose or enter the courier.' }),
      ...(values.tracking_number.trim() ? {} : { tracking_number: 'Enter the tracking number (AWB) from the label.' }),
    }) as Record<string, string>,
    save: (values) => adminApi.post<AdminOrderDetail>(`/orders/${order.id}/ship`, values),
    savedMessage: 'Order shipped, the customer has been told',
    onSaved: onChange,
  });
  const { courier, tracking_number, tracking_url } = form.values;

  /** The link follows the courier and number until somebody writes another one. */
  function setParcel(next: { courier?: string; tracking_number?: string }) {
    const known = trackingUrlOf(courier, tracking_number) ?? '';
    const parcel = { courier, tracking_number, ...next };
    form.patch({ ...next, ...(tracking_url === known && { tracking_url: trackingUrlOf(parcel.courier, parcel.tracking_number) ?? '' }) });
  }

  return (
    <Form form={form} className="p-4">
      <div className="grid gap-4 md:grid-cols-2">
        <FormField form={form} name="courier" label="Courier" required>
          {(f) => <Input list="couriers" maxLength={80} placeholder="Delhivery" value={f.value} disabled={f.disabled} onChange={(e) => setParcel({ courier: e.target.value })} />}
        </FormField>
        <datalist id="couriers">
          {COURIER_NAMES.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <FormField form={form} name="tracking_number" label="Tracking number (AWB)" required>
          {(f) => <Input maxLength={80} autoComplete="off" value={f.value} disabled={f.disabled} onChange={(e) => setParcel({ tracking_number: e.target.value })} />}
        </FormField>
        <TextField
          form={form}
          name="tracking_url"
          label="Tracking link"
          type="url"
          placeholder="https://"
          hint="Filled in for known couriers. The customer gets this link."
          aside={
            /^https?:\/\//.test(tracking_url) && (
              <a href={tracking_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:underline">
                Test it <ExternalLink size={13} aria-hidden />
              </a>
            )
          }
        />
        <FormField form={form} name="eta" label="Expected delivery" hint="Optional.">
          {(f) => <DateInput {...f} min={today()} />}
        </FormField>
      </div>
      <Button type="submit" loading={form.saving} icon={<Truck size={17} />} className="mt-4">
        Mark as shipped
      </Button>
    </Form>
  );
}
