'use client';

import { RefreshCw, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn, type BulkAction } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type { CsvColumn } from '@/lib/admin/csv';
import { useAdmin } from '@/lib/admin/session';
import { STATUS_SETS, statusOptions } from '@/lib/admin/status';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { date, dateTime, inr, plural, time } from '@/lib/format';
import { PAYMENT_METHOD } from '@/lib/order-status';
import { readablePhone } from '@/lib/phone';
import type { AdminOrderRow } from '@/types/admin';
import type { OrderStatus } from '@/types/api';
import { OrderLink, Person, Stacked } from '../shared';
import { BulkStatusDialog } from './bulk-status-dialog';

const FILTERS = ['status', 'payment_status', 'payment_method', 'from', 'to'] as const;

const CSV: CsvColumn<AdminOrderRow>[] = [
  ['Order', (o) => o.order_number],
  ['Placed', (o) => dateTime(o.created_at)],
  ['Customer', (o) => o.customer.name],
  ['E-mail', (o) => o.customer.email],
  ['Phone', (o) => o.customer.phone],
  ['City', (o) => o.city],
  ['Items', (o) => o.item_count],
  ['Amount', (o) => o.grand_total],
  ['Payment method', (o) => PAYMENT_METHOD[o.payment_method] + (o.is_test ? ', test mode' : '')],
  ['Payment', (o) => STATUS_SETS.payment[o.payment_status].label],
  ['Status', (o) => STATUS_SETS.order[o.status].label],
];

export function OrderList() {
  const { can, refresh } = useAdmin();
  const canEdit = can('orders', 'edit');
  const [bulk, setBulk] = useState<{ rows: AdminOrderRow[]; finish: (changed: boolean) => void } | null>(null);
  const list = useAdminList<AdminOrderRow, { status_counts: Record<OrderStatus | 'all', number> }, (typeof FILTERS)[number]>('/orders', { filters: FILTERS, defaults: { sort: 'newest' } });
  const counts = list.meta?.status_counts;

  const columns: AdminColumn<AdminOrderRow>[] = [
    {
      key: 'order',
      header: 'Order',
      phone: 'title',
      sort: { asc: 'oldest', desc: 'newest' },
      cell: (o) => (
        <Stacked note={`${date(o.created_at)}, ${time(o.created_at)}`}>
          <OrderLink number={o.order_number} id={o.id} />
        </Stacked>
      ),
    },
    { key: 'customer', header: 'Customer', cell: (o) => <Person name={o.customer.name} avatar={o.customer.avatar} note={readablePhone(o.customer.phone)} href={can('customers') && `/admin/customers/${o.customer.id}`} /> },
    { key: 'city', header: 'City', from: '2xl', cell: (o) => o.city ?? <span className="text-ink-500">Digital order</span> },
    { key: 'items', header: 'Items', from: 'lg', className: 'whitespace-nowrap', cell: (o) => plural(o.item_count, 'item') },
    { key: 'amount', header: 'Amount', align: 'right', sort: { asc: 'amount_asc', desc: 'amount_desc' }, cell: (o) => <span className="font-semibold">{inr(o.grand_total)}</span> },
    {
      key: 'payment',
      header: 'Payment',
      cell: (o) => (
        <Stacked note={o.payment_method === 'cod' ? 'Cash on delivery' : o.is_test ? 'Online, test mode' : 'Online'}>
          <StatusPill set="payment" value={o.payment_status} />
        </Stacked>
      ),
    },
    { key: 'status', header: 'Status', phone: 'aside', cell: (o) => <StatusPill set="order" value={o.status} /> },
  ];

  const bulkActions: BulkAction<AdminOrderRow>[] = [
    {
      label: 'Change status',
      icon: <RefreshCw size={16} />,
      run: (rows) => new Promise<boolean>((finish) => setBulk({ rows, finish })),
    },
  ];

  function closeBulk(changed: boolean) {
    bulk?.finish(changed);
    setBulk(null);
    if (!changed) return;
    list.reload();
    refresh();
  }

  return (
    <>
      <PageHeader title="Orders" />
      <Card flush>
        <FilterTabs list={list} name="status" label="Order status" tabs={[{ value: '', label: 'All', count: counts?.all }, { value: 'to_pack', label: 'To pack', count: counts && counts.placed + counts.processing }, ...statusOptions('order').map((tab) => ({ ...tab, count: counts?.[tab.value as OrderStatus] }))]} />
        <FilterBar
          list={list}
          search="Order, name, phone, e-mail"
          filters={[
            { name: 'payment_status', label: 'Payment status', all: 'Paid or not', options: statusOptions('payment') },
            { name: 'payment_method', label: 'Payment method', all: 'All methods', options: Object.entries(PAYMENT_METHOD).map(([value, label]) => ({ value, label })) },
          ]}
          dates
        >
          <ExportButton<AdminOrderRow> name="orders" list={list} columns={CSV} />
        </FilterBar>
        <DataTable
          caption="Orders"
          columns={columns}
          list={list}
          rowKey={(o) => o.id}
          bulkActions={canEdit ? bulkActions : undefined}
          empty={<EmptyState compact icon={<ShoppingCart />} title="No orders yet" text="New orders appear here as soon as a customer checks out." />}
        />
      </Card>
      {bulk && <BulkStatusDialog orders={bulk.rows} onClose={closeBulk} />}
    </>
  );
}
