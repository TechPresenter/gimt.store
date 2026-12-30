'use client';

import { Undo2 } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { statusOptions, STATUS_SETS } from '@/lib/admin/status';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { dateTime, inr } from '@/lib/format';
import type { AdminRefund } from '@/types/admin';
import { OrderLink, Stacked } from '../shared';

const MODE: Record<AdminRefund['mode'], string> = { gateway: 'Original method', manual: 'By hand' };

const COLUMNS: AdminColumn<AdminRefund>[] = [
  { key: 'order', header: 'Order', phone: 'title', cell: (r) => <Stacked note={r.refund_ref}><OrderLink number={r.order_number} /></Stacked> },
  { key: 'reason', header: 'Reason', cell: (r) => r.reason ?? <span className="text-ink-500">None given</span> },
  { key: 'mode', header: 'Sent', cell: (r) => <Stacked note={r.gateway_refund_id}>{MODE[r.mode]}</Stacked> },
  { key: 'date', header: 'Date', className: 'whitespace-nowrap', cell: (r) => <Stacked note={r.created_by ?? 'Automatic'}>{dateTime(r.created_at)}</Stacked> },
  { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <b className="font-semibold">{inr(r.amount)}</b> },
  { key: 'status', header: 'Status', phone: 'aside', cell: (r) => <StatusPill set="refund" value={r.status} /> },
];

export function RefundList() {
  const list = useAdminList<AdminRefund, unknown, 'status' | 'mode' | 'from' | 'to'>('/refunds', { filters: ['status', 'mode', 'from', 'to'], defaults: { sort: 'newest' } });
  return (
    <>
      <PageHeader title="Refunds" />
      <Card flush>
        <FilterBar
          list={list}
          search="Search by order, reference or reason"
          filters={[
            { name: 'status', label: 'Status', all: 'All statuses', options: statusOptions('refund') },
            { name: 'mode', label: 'Sent', all: 'Sent either way', options: Object.entries(MODE).map(([value, label]) => ({ value, label })) },
          ]}
          dates
        >
          <ExportButton<AdminRefund>
            name="refunds"
            list={list}
            columns={[['Order', (r) => r.order_number], ['Reference', (r) => r.refund_ref], ['Amount', (r) => r.amount], ['Reason', (r) => r.reason], ['Sent', (r) => MODE[r.mode]], ['Status', (r) => STATUS_SETS.refund[r.status].label], ['Date', (r) => dateTime(r.created_at)], ['By', (r) => r.created_by]]}
          />
        </FilterBar>
        <DataTable
          caption="Refunds"
          columns={COLUMNS}
          list={list}
          rowKey={(r) => r.id}
          empty={
            <EmptyState
              compact
              icon={<Undo2 />}
              title="No refunds yet"
              text="Open an order and choose “Refund” in the payment panel."
              action={
                <Button href="/admin/orders" variant="outline">
                  All orders
                </Button>
              }
            />
          }
        />
      </Card>
    </>
  );
}
