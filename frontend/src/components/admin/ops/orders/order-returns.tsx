'use client';

import { ChartCard } from '@/components/admin/kit/chart-card';
import { usePanel } from '@/components/admin/kit/slide-over';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { useAdmin } from '@/lib/admin/session';
import { dateTime, inr } from '@/lib/format';
import type { AdminOrderDetail, AdminReturnRow } from '@/types/admin';
import type { ReturnRequest } from '@/types/api';
import { canDecide, ReturnPanel } from '../returns/return-panel';

/** The returned share of what the customer paid for the line. */
function toRow(order: AdminOrderDetail, request: ReturnRequest): AdminReturnRow {
  const item = order.items.find((line) => line.id === request.order_item_id);
  return { ...request, customer_name: order.contact_name, refund_value: item ? Math.round((item.line_total * request.qty * 100) / item.qty) / 100 : 0 };
}

export function OrderReturns({ order, reload }: { order: AdminOrderDetail; reload: () => void }) {
  const { can } = useAdmin();
  const panel = usePanel<AdminReturnRow>();
  if (!order.returns.length) return null;
  return (
    <ChartCard title="Returns" flush>
      <ul className="divide-y divide-line border-t border-line text-sm">
        {order.returns.map((request) => {
          const row = toRow(order, request);
          return (
            <li key={request.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold text-ink-900">
                  {request.qty} × {request.item_name}
                </p>
                <p>{request.reason}</p>
                <p className="text-xs text-ink-500">
                  {dateTime(request.created_at)} · worth {inr(row.refund_value)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusPill set="return" value={request.status} />
                <Button size="sm" variant="outline" onClick={() => panel.show(row)}>
                  {canDecide(request.status) && can('orders', 'edit') ? 'Handle' : 'Details'}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {panel.item && <ReturnPanel key={panel.key} open={panel.open} onClose={panel.close} item={panel.item} order={order} onDone={reload} />}
    </ChartCard>
  );
}
