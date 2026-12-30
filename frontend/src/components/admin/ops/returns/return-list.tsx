'use client';

import { Undo2 } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { date, inr, plural } from '@/lib/format';
import type { AdminReturnRow } from '@/types/admin';
import { OrderLink, Stacked } from '../shared';
import { canDecide, ReturnPanel } from './return-panel';

const TABS = [
  { value: 'open', label: 'Open' },
  { value: 'requested', label: 'To decide' },
  { value: 'approved', label: 'Waiting for parcel' },
  { value: 'received', label: 'To refund' },
  { value: 'refunded', label: 'Completed' },
  { value: 'rejected', label: 'Rejected' },
  { value: '', label: 'All' },
];

export function ReturnList() {
  const { can } = useAdmin();
  const canEdit = can('orders', 'edit');
  const panel = usePanel<AdminReturnRow>();
  // Notifications link here with an order number: that return may have any status by now.
  const [status] = useState(() => (new URLSearchParams(location.search).has('q') ? '' : 'requested'));
  const list = useAdminList<AdminReturnRow, unknown, 'status'>('/returns', { filters: ['status'], defaults: { status, sort: 'newest' } });

  const columns: AdminColumn<AdminReturnRow>[] = [
    { key: 'item', header: 'Item', phone: 'title', cell: (r) => <Stacked note={`${plural(r.qty, 'unit')} · ${r.customer_name}`}><span className="font-medium">{r.item_name}</span></Stacked> },
    { key: 'order', header: 'Order', cell: (r) => <OrderLink number={r.order_number} /> },
    { key: 'reason', header: 'Reason', cell: (r) => <Stacked note={r.details && <span className="line-clamp-2 max-w-80">{r.details}</span>}>{r.reason}</Stacked> },
    { key: 'value', header: 'Value', align: 'right', cell: (r) => inr(r.refund_value) },
    { key: 'date', header: 'Requested', from: 'xl', className: 'whitespace-nowrap', cell: (r) => date(r.created_at) },
    { key: 'status', header: 'Status', phone: 'aside', cell: (r) => <StatusPill set="return" value={r.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (r) => (
        <Button size="sm" variant="outline" onClick={() => panel.show(r)}>
          {canEdit && canDecide(r.status) ? 'Handle' : 'Details'}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Returns" />
      <Card flush>
        <FilterTabs list={list} name="status" label="Status" tabs={TABS} />
        <FilterBar list={list} search="Search by order, customer or product">
          <ExportButton<AdminReturnRow>
            name="returns"
            list={list}
            columns={[['Order', (r) => r.order_number], ['Customer', (r) => r.customer_name], ['Item', (r) => r.item_name], ['Quantity', (r) => r.qty], ['Reason', (r) => r.reason], ['Details', (r) => r.details], ['Value', (r) => r.refund_value], ['Status', (r) => r.status], ['Requested', (r) => date(r.created_at)]]}
          />
        </FilterBar>
        <DataTable
          caption="Returns"
          columns={columns}
          list={list}
          rowKey={(r) => r.id}
          empty={
            <EmptyState
              compact
              icon={<Undo2 />}
              title={list.filters.status ? 'Nothing here right now' : 'No returns yet'}
              text="Customers ask for a return on their order page. New requests appear under “To decide”."
              action={
                list.filters.status && (
                  <Button variant="outline" onClick={() => list.set({ status: '' })}>
                    Show all returns
                  </Button>
                )
              }
            />
          }
        />
      </Card>
      {panel.item && <ReturnPanel key={panel.key} open={panel.open} onClose={panel.close} item={panel.item} onDone={list.reload} />}
    </>
  );
}
