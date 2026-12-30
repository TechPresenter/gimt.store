'use client';

import { ChevronDown } from 'lucide-react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { buttonClass } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { errorMessage } from '@/lib/api-client';
import { SHIPMENT_STATUS } from '@/lib/order-status';
import type { AdminShipmentRow } from '@/types/admin';
import type { OrderStatus, Shipment } from '@/types/api';

type Status = Shipment['status'];

const CHOICES: Status[] = ['in_transit', 'out_for_delivery', 'delivered', 'failed', 'returned'];
const CLOSED = ['delivered', 'returned'];

interface ShipmentStatusProps {
  shipment: { id: number; status: string; tracking_number: string; order_number: string };
  /** When known; a parcel can only change while its order is on the way. */
  orderStatus?: OrderStatus;
  /** Unpaid cash order: delivery records the cash and a parcel that comes back cancels the order. Others go back to “packed”. null = not known. */
  cod: boolean | null;
  onDone: (shipment: AdminShipmentRow) => void;
}

/** Status of a parcel, as a menu for staff who may change it. */
export function ShipmentStatus({ shipment, orderStatus, cod, onDone }: ShipmentStatusProps) {
  const { can, refresh } = useAdmin();
  const confirm = useConfirm();
  const toast = useToast();
  const onTheWay = orderStatus ? ['shipped', 'out_for_delivery'].includes(orderStatus) : !CLOSED.includes(shipment.status);
  if (!can('shipping', 'edit') || !onTheWay) return <StatusPill set="shipment" value={shipment.status} />;

  const save = async (status: Status) => {
    const updated = await adminApi.patch<AdminShipmentRow>(`/shipments/${shipment.id}`, { status });
    toast.success(`Parcel marked as ${SHIPMENT_STATUS[status].label.toLowerCase()}`);
    onDone(updated);
    refresh();
  };

  const NOTES: Partial<Record<Status, string>> = {
    delivered: `Order #${shipment.order_number} becomes delivered too and the customer gets an e-mail.${cod === false ? '' : ' For cash on delivery the amount is recorded as received.'}`,
    returned:
      cod === false
        ? `Order #${shipment.order_number} is already paid and goes back to “Packed”. Send it again there, or cancel it to put the items back into stock and refund the customer. Choose “Delivery failed” while the courier still tries.`
        : `An unpaid cash order is cancelled and its items go back into stock. A paid order goes back to “Packed”: send it again there, or cancel and refund it. This is final: choose “Delivery failed” while the courier still tries.`,
  };

  async function choose(status: Status) {
    const text = NOTES[status];
    if (text) return void (await confirm({ title: `Parcel ${SHIPMENT_STATUS[status].label.toLowerCase()}?`, text, confirmLabel: status === 'delivered' ? 'Mark as delivered' : 'Mark as returned', danger: status === 'returned', run: () => save(status) }));
    await save(status).catch((error: unknown) => toast.error(errorMessage(error)));
  }

  return (
    <Dropdown
      align="end"
      label={`Change the status of parcel ${shipment.tracking_number}`}
      triggerClass={buttonClass({ variant: 'ghost', size: 'sm' }, '-mx-1.5 px-1.5!')}
      trigger={
        <>
          <StatusPill set="shipment" value={shipment.status} /> <ChevronDown size={15} aria-hidden />
        </>
      }
      items={CHOICES.filter((status) => status !== shipment.status).map((status) => ({ label: SHIPMENT_STATUS[status].label, danger: status === 'returned', onSelect: () => void choose(status) }))}
    />
  );
}
