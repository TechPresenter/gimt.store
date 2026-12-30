'use client';

import { WalletCards } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdmin } from '@/lib/admin/session';
import { statusOptions, STATUS_SETS } from '@/lib/admin/status';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { dateTime, inr } from '@/lib/format';
import type { AdminPayment } from '@/types/admin';
import { SyncButton } from '../orders/payment-card';
import { OrderLink, Stacked } from '../shared';
import { GATEWAY, gatewayName, methodName } from './names';

export function PaymentList() {
  const { can } = useAdmin();
  const list = useAdminList<AdminPayment, unknown, 'status' | 'gateway' | 'from' | 'to'>('/payments', { filters: ['status', 'gateway', 'from', 'to'], defaults: { sort: 'newest' } });

  const columns: AdminColumn<AdminPayment>[] = [
    { key: 'order', header: 'Order', phone: 'title', cell: (p) => <Stacked note={p.customer_name}><OrderLink number={p.order_number} /></Stacked> },
    { key: 'gateway', header: 'Method', cell: (p) => <Stacked note={p.method && p.gateway === 'cashfree' && methodName(p.method)}>{gatewayName(p)}</Stacked> },
    { key: 'id', header: 'Payment ID', from: 'xl', cell: (p) => <Stacked note={p.error_message && <span className="text-rose">{p.error_message}</span>}>{p.gateway_payment_id ? <span className="text-[13px] break-all">{p.gateway_payment_id}</span> : <span className="text-ink-500">None</span>}</Stacked> },
    { key: 'date', header: 'Date', className: 'whitespace-nowrap', cell: (p) => <Stacked note={p.paid_at ? 'Paid' : 'Started'}>{dateTime(p.paid_at ?? p.created_at)}</Stacked> },
    { key: 'amount', header: 'Amount', align: 'right', cell: (p) => <b className="font-semibold">{inr(p.amount)}</b> },
    { key: 'status', header: 'Status', phone: 'aside', cell: (p) => <StatusPill set="transaction" value={p.status} /> },
  ];
  // Only Cashfree can be asked, and only about payments that are not settled.
  if (can('payments', 'edit') && list.rows?.some((p) => p.gateway === 'cashfree')) {
    columns.push({
      key: 'actions',
      header: '',
      align: 'right',
      cell: (p) => p.gateway === 'cashfree' && !['success', 'refunded'].includes(p.status) && <SyncButton payment={p} onDone={(updated) => list.setRows((rows) => rows.map((row) => (row.id === updated.id ? updated : row)))} />,
    });
  }

  return (
    <>
      <PageHeader title="Payments" />
      <Card flush>
        <FilterBar
          list={list}
          search="Search by order, name or payment ID"
          filters={[
            { name: 'status', label: 'Status', all: 'All statuses', options: statusOptions('transaction') },
            { name: 'gateway', label: 'Method', all: 'All methods', options: Object.entries(GATEWAY).map(([value, label]) => ({ value, label })) },
          ]}
          dates
        >
          <ExportButton<AdminPayment>
            name="payments"
            list={list}
            columns={[['Order', (p) => p.order_number], ['Customer', (p) => p.customer_name], ['Method', gatewayName], ['Paid with', (p) => p.method], ['Payment ID', (p) => p.gateway_payment_id], ['Amount', (p) => p.amount], ['Status', (p) => STATUS_SETS.transaction[p.status].label], ['Started', (p) => dateTime(p.created_at)], ['Paid', (p) => p.paid_at && dateTime(p.paid_at)], ['Error', (p) => p.error_message]]}
          />
        </FilterBar>
        <DataTable caption="Payments" columns={columns} list={list} rowKey={(p) => p.id} empty={<EmptyState compact icon={<WalletCards />} title="No payments yet" text="The first payment appears here with the first order." />} />
      </Card>
    </>
  );
}
