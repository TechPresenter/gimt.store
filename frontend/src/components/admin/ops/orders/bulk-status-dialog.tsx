'use client';

import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { RadioCards } from '@/components/ui/choice';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/providers/toast';
import { adminApi } from '@/lib/admin/api';
import { errorMessage } from '@/lib/api-client';
import { plural } from '@/lib/format';
import type { AdminOrderRow } from '@/types/admin';
import type { OrderStatus } from '@/types/api';

/** Orders move one step at a time, so each target takes orders from exactly one status. */
const STEPS = [
  { value: 'processing', from: 'placed', title: 'Processing' },
  { value: 'packed', from: 'processing', title: 'Packed' },
  { value: 'shipped', from: 'packed', title: 'Shipped' },
  { value: 'out_for_delivery', from: 'shipped', title: 'Out for delivery' },
  { value: 'delivered', from: 'out_for_delivery', title: 'Delivered' },
] as const satisfies { value: OrderStatus; from: OrderStatus; title: string }[];
type Target = (typeof STEPS)[number]['value'];

interface Result {
  updated: number;
  skipped: { order_number: string; reason: string }[];
}

export function BulkStatusDialog({ orders, onClose }: { orders: AdminOrderRow[]; onClose: (changed: boolean) => void }) {
  const toast = useToast();
  const ready = (from: OrderStatus) => orders.filter((order) => order.status === from).length;
  const [target, setTarget] = useState<Target | null>(() => STEPS.reduce((best, step) => (ready(step.from) > ready(best.from) ? step : best)).value);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const chosen = STEPS.find((step) => step.value === target);
  const movable = chosen ? ready(chosen.from) : 0;

  async function run() {
    setBusy(true);
    try {
      setResult(await adminApi.post<Result>('/orders/bulk-status', { ids: orders.map((order) => order.id), status: target }));
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  const close = () => !busy && onClose(!!result);

  return (
    <Modal
      open
      onClose={close}
      title={result ? 'Status changed' : `Change the status of ${plural(orders.length, 'order')}`}
      description={result ? undefined : 'Every customer gets an e-mail about the new status.'}
      footer={
        <div className="flex justify-end gap-3">
          {result ? (
            <Button onClick={close}>Done</Button>
          ) : (
            <>
              <Button variant="outline" onClick={close} disabled={busy}>
                Go back
              </Button>
              <Button onClick={() => void run()} loading={busy} disabled={!movable}>
                {movable ? `Update ${plural(movable, 'order')}` : 'Nothing to update'}
              </Button>
            </>
          )}
        </div>
      }
    >
      {result ? (
        <div className="grid gap-4">
          {result.updated > 0 && <Alert tone="success" title={`${plural(result.updated, 'order')} marked as ${chosen?.title.toLowerCase()}`} />}
          {result.skipped.length > 0 && (
            <Alert tone="warning" title={`${plural(result.skipped.length, 'order')} left as before`}>
              <ul className="mt-1 space-y-1">
                {result.skipped.map((order) => (
                  <li key={order.order_number}>
                    <b className="font-semibold text-ink-900">#{order.order_number}</b> {order.reason}
                  </li>
                ))}
              </ul>
            </Alert>
          )}
        </div>
      ) : (
        <div className="grid gap-4">
          <RadioCards
            legend="New status"
            className="gap-2"
            value={target}
            onChange={setTarget}
            options={STEPS.map((step) => ({
              value: step.value,
              title: step.title,
              disabled: !ready(step.from),
              aside: ready(step.from) ? `${ready(step.from)} of ${orders.length}` : <span className="font-normal text-ink-500">None ready</span>,
            }))}
          />
          {target === 'shipped' && <Alert tone="info">This does not save a tracking number. To book a courier or add a tracking link, ship from the order page.</Alert>}
          {movable > 0 && movable < orders.length && <p className="text-sm text-ink-500">Orders move one step at a time. The other {orders.length - movable} stay as they are.</p>}
        </div>
      )}
    </Modal>
  );
}
