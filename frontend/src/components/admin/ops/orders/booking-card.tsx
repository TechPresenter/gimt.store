'use client';

import { Ban, CalendarClock, ChevronDown, ExternalLink, PackageCheck, RefreshCw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { FormField } from '@/components/admin/kit/form';
import { DateInput } from '@/components/admin/kit/inputs';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { timeAgo, today } from '@/lib/admin/dates';
import { STATUS_SETS } from '@/lib/admin/status';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { errorMessage } from '@/lib/api-client';
import { date, dateTime, inr, number } from '@/lib/format';
import type { CourierDesk, CourierStatus } from '@/types/admin';
import { isOpenBooking } from '../couriers';
import { Facts, FormDialog } from '../shared';
import { LabelButton } from '../shipping/label-button';

type Booking = CourierDesk['bookings'][number];

/** States that say too little by themselves. What the server wrote about this parcel stands below. */
const MEANING: Partial<Record<CourierStatus, (partner: string) => string>> = {
  booking: () => 'The booking is on its way to the partner.',
  unclear: (partner) => `Do not book again yet: the shop keeps asking ${partner}.`,
  refused: (partner) => `${partner} did not book this parcel.`,
  cancelling: (partner) => `${partner} still has to confirm this. Do not hand the parcel over.`,
  coming_back: () => 'The parcel is on its way back to you. The order changes when it has arrived.',
  lost: (partner) => `The parcel is lost or damaged. Ask ${partner} about compensation, and the customer about a new parcel or a refund.`,
};

const TONES: Partial<Record<CourierStatus, 'info' | 'error'>> = { booking: 'info', refused: 'error', lost: 'error' };

interface BookingCardProps {
  booking: Booking;
  canEdit: boolean;
  onDesk: (desk: CourierDesk) => void;
  /** Status of its shipment, which staff can change by hand. */
  shipment?: ReactNode;
}

/** One parcel at a shipping partner and everything that can be done with it. */
export function BookingCard({ booking, canEdit, onDesk, shipment }: BookingCardProps) {
  const { status, partner_label, courier_name, awb, problem } = booking;
  const isOpen = isOpenBooking(booking);
  const meaning = MEANING[status]?.(partner_label);
  return (
    <section aria-label={`Parcel ${awb ?? `with ${partner_label}`}`} className="grid gap-3 border-b border-line px-4 py-3.5 text-sm last:border-0">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0">
          <p className="font-semibold break-words text-ink-900">{[courier_name ?? partner_label, awb].filter(Boolean).join(' · ')}</p>
          <p className="text-xs text-ink-500">
            {[courier_name && courier_name !== partner_label && partner_label, booking.booked_at ? `booked ${dateTime(booking.booked_at)}` : dateTime(booking.created_at), isOpen && booking.eta && `expected ${date(booking.eta)}`].filter(Boolean).join(', ')}
          </p>
        </div>
        <span className="flex flex-wrap gap-1.5">
          {booking.is_test && <TonePill tone="amber">Test mode</TonePill>}
          <StatusPill set="courier" value={status} />
        </span>
      </div>
      {(meaning || problem) && (
        <Alert tone={TONES[status] ?? 'warning'} title={meaning && problem ? meaning : undefined}>
          {problem ?? meaning}
        </Alert>
      )}
      {booking.last_text && (
        <p className="text-ink-900">
          {booking.last_text}
          {booking.checked_at && <span className="text-xs text-ink-500"> · asked {timeAgo(booking.checked_at)}</span>}
        </p>
      )}
      {awb && (
        <Facts
          className="gap-x-8 sm:grid-cols-2"
          rows={[
            ['Price', booking.charge !== null && inr(booking.charge)],
            ['Cash to collect', booking.cod_amount > 0 && inr(booking.cod_amount)],
            ['Weight', `${number(booking.weight_grams)} g`],
            ['Pickup', booking.pickup_at && date(booking.pickup_at)],
            ['Label', status === 'booked' && !booking.has_label && !booking.label_url && `Not here yet. Ask again or print it at ${partner_label}.`],
            ['Customer sees', shipment],
          ].map(([label, value]) => [label as string, value || null])}
        />
      )}
      <Actions booking={booking} canEdit={canEdit} onDesk={onDesk} />
      {booking.events.length > 0 && (
        <details className="group">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded font-semibold text-brand-700 [&::-webkit-details-marker]:hidden">
            Way of the parcel <ChevronDown size={15} aria-hidden className="transition-transform group-open:rotate-180" />
          </summary>
          <ol className="mt-2 grid gap-2 border-l border-line pl-3.5">
            {booking.events.map((event, i) => (
              <li key={`${event.at}${i}`}>
                <p className="break-words text-ink-900">{event.text}</p>
                <p className="text-xs text-ink-500">{[dateTime(event.at), event.location].filter(Boolean).join(' · ')}</p>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}

function Actions({ booking, canEdit, onDesk }: Pick<BookingCardProps, 'booking' | 'canEdit' | 'onDesk'>) {
  const { id, awb, partner_label, tracking_url } = booking;
  const confirm = useConfirm();
  const toast = useToast();
  const [isAsking, setAsking] = useState(false);
  const [isPickupOpen, setPickupOpen] = useState(false);

  /** Resolves to the booking as it is afterwards. */
  async function send(action: 'refresh' | 'cancel' | 'shipped'): Promise<Booking | undefined> {
    const desk = await adminApi.post<CourierDesk>(`/courier-bookings/${id}/${action}`);
    onDesk(desk);
    return desk.bookings.find((other) => other.id === id);
  }

  async function refresh() {
    setAsking(true);
    try {
      const now = await send('refresh');
      if (now) toast.success(`${partner_label}: ${STATUS_SETS.courier[now.status].label.toLowerCase()}`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setAsking(false);
    }
  }

  const cancel = () =>
    confirm({
      ...(awb
        ? { title: `Cancel parcel ${awb}?`, text: 'Do not hand it to the courier any more. The order stays packed, and you can book again.' }
        : { title: 'Give up this booking?', text: `${partner_label} never confirmed it. Look in its panel whether the parcel exists and cancel it there. Then you can book again here.` }),
      confirmLabel: 'Cancel booking',
      danger: true,
      run: async () => toast.success((await send('cancel'))?.status === 'cancelled' ? 'Booking cancelled' : `${partner_label} has been asked to cancel it`),
    });

  const markShipped = () =>
    confirm({
      title: 'Has the courier collected the parcel?',
      text: 'The order becomes shipped and the customer gets the tracking number.',
      confirmLabel: 'Mark as shipped',
      run: async () => {
        await send('shipped');
        toast.success('Order shipped, the customer has been told');
      },
    });

  return (
    <div className="flex flex-wrap items-center gap-2 empty:hidden">
      <LabelButton booking={booking} />
      {tracking_url && (
        <Button size="sm" variant="outline" icon={<ExternalLink size={15} />} href={tracking_url}>
          Track
        </Button>
      )}
      {canEdit && booking.can_refresh && (
        <Button size="sm" variant="outline" icon={<RefreshCw size={15} />} loading={isAsking} onClick={() => void refresh()}>
          Ask again
        </Button>
      )}
      {canEdit && booking.can_request_pickup && (
        <Button size="sm" variant="outline" icon={<CalendarClock size={15} />} onClick={() => setPickupOpen(true)}>
          Order pickup
        </Button>
      )}
      {canEdit && booking.can_mark_shipped && (
        <Button size="sm" variant="outline" icon={<PackageCheck size={15} />} onClick={() => void markShipped()}>
          Mark as shipped
        </Button>
      )}
      {canEdit && booking.can_cancel && (
        <Button size="sm" variant="ghost" icon={<Ban size={15} />} onClick={() => void cancel()}>
          Cancel booking
        </Button>
      )}
      <PickupDialog id={id} open={isPickupOpen} onClose={() => setPickupOpen(false)} onDesk={onDesk} />
    </div>
  );
}

function PickupDialog({ id, open, onClose, onDesk }: { id: number; open: boolean; onClose: () => void; onDesk: (desk: CourierDesk) => void }) {
  const form = useAdminForm({
    initial: { date: null as string | null },
    save: (values) => adminApi.post<CourierDesk>(`/courier-bookings/${id}/pickup`, values),
    savedMessage: 'Pickup ordered',
    warnUnsaved: false,
    onSaved: (desk) => {
      onDesk(desk);
      onClose();
    },
  });
  return (
    <FormDialog open={open} onClose={onClose} title="When should the courier come?" form={form} saveLabel="Order pickup">
      <FormField form={form} name="date" label="Pickup day" hint="Empty = the next possible day.">
        {(f) => <DateInput {...f} min={today()} />}
      </FormField>
    </FormDialog>
  );
}
