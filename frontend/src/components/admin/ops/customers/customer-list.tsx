'use client';

import { Users } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { statusOptions } from '@/lib/admin/status';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { date, inr, number } from '@/lib/format';
import { readablePhone } from '@/lib/phone';
import type { CustomerRow } from '@/types/admin';
import { Person } from '../shared';

const COLUMNS: AdminColumn<CustomerRow>[] = [
  { key: 'name', header: 'Customer', phone: 'title', sort: 'name', cell: (c) => <Person name={c.name} avatar={c.avatar} note={c.email} href={`/admin/customers/${c.id}`} /> },
  { key: 'phone', header: 'Phone', from: 'lg', cell: (c) => (c.phone && readablePhone(c.phone)) ?? <span className="text-ink-500">None</span> },
  { key: 'orders', header: 'Orders', align: 'right', sort: 'orders', cell: (c) => number(c.order_count) },
  { key: 'spent', header: 'Spent', align: 'right', sort: 'spent', cell: (c) => <span className="font-semibold">{inr(c.total_spent)}</span> },
  { key: 'last', header: 'Last order', from: 'lg', sort: 'last_order', className: 'whitespace-nowrap', cell: (c) => (c.last_order_at ? date(c.last_order_at) : <span className="text-ink-500">Never</span>) },
  { key: 'joined', header: 'Joined', from: 'xl', sort: 'newest', className: 'whitespace-nowrap', cell: (c) => date(c.created_at) },
  { key: 'status', header: 'Status', phone: 'aside', cell: (c) => <StatusPill set="account" value={c.status} /> },
];

export function CustomerList() {
  const list = useAdminList<CustomerRow, unknown, 'status' | 'from' | 'to'>('/customers', { filters: ['status', 'from', 'to'], defaults: { sort: 'newest' } });
  return (
    <>
      <PageHeader title="Customers" />
      <Card flush>
        <FilterBar list={list} search="Search by name, e-mail or phone" filters={[{ name: 'status', label: 'Status', all: 'All customers', options: statusOptions('account') }]} dates>
          <ExportButton<CustomerRow>
            name="customers"
            list={list}
            columns={[['Name', (c) => c.name], ['E-mail', (c) => c.email], ['Phone', (c) => c.phone], ['Orders', (c) => c.order_count], ['Spent', (c) => c.total_spent], ['Last order', (c) => c.last_order_at && date(c.last_order_at)], ['Joined', (c) => date(c.created_at)], ['Status', (c) => c.status]]}
          />
        </FilterBar>
        <DataTable caption="Customers" columns={COLUMNS} list={list} rowKey={(c) => c.id} empty={<EmptyState compact icon={<Users />} title="No customers yet" text="People appear here when they create an account or place an order." />} />
      </Card>
    </>
  );
}
