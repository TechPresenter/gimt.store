'use client';

import { ClipboardList, Plus } from 'lucide-react';
import Link from 'next/link';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { date, inr, number } from '@/lib/format';
import type { Purchase } from '@/types/admin';
import { useTotals } from '../use-totals';

const STATUSES = ['draft', 'received', 'cancelled'] as const;

export function PurchaseList() {
  const list = useAdminList<Purchase, unknown, 'status' | 'vendor_id' | 'from' | 'to'>('/purchases', { filters: ['status', 'vendor_id', 'from', 'to'], defaults: { sort: 'newest' } });
  const { totals } = useTotals('/purchases', 'status', STATUSES);
  const options = useAdminOptions();
  const { can } = useAdmin();
  const editable = can('vendors', 'edit');

  const columns: AdminColumn<Purchase>[] = [
    {
      key: 'number',
      header: 'Purchase',
      phone: 'title',
      cell: (row) => (
        <Link href={`/admin/purchases/${row.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
          {row.purchase_number}
          {row.bill_number && <span className="block text-xs font-normal text-ink-500">Bill {row.bill_number}</span>}
        </Link>
      ),
    },
    { key: 'vendor', header: 'Vendor', cell: (row) => <span className="font-medium text-ink-900">{row.vendor.company}</span> },
    { key: 'date', header: 'Date', sort: 'date', cell: (row) => <span className="whitespace-nowrap">{date(row.purchase_date)}</span> },
    { key: 'items', header: 'Products', align: 'right', from: 'lg', cell: (row) => number(row.item_count) },
    { key: 'total', header: 'Total', align: 'right', sort: 'total', cell: (row) => <span className="font-semibold whitespace-nowrap text-ink-900">{inr(row.total)}</span> },
    { key: 'status', header: 'Status', phone: 'aside', cell: (row) => <StatusPill set="purchase" value={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <Button variant="outline" size="sm" href={`/admin/purchases/${row.id}`} aria-label={`Open ${row.purchase_number}`}>
          {row.status === 'draft' && editable ? 'Edit or receive' : 'Open'}
        </Button>
      ),
    },
  ];

  const newButton = editable && (
    <Button href="/admin/purchases/new" icon={<Plus size={17} />}>
      New purchase
    </Button>
  );

  return (
    <>
      <PageHeader
        title="Purchases"
        actions={
          <>
            <ExportButton
              name="purchases"
              list={list}
              columns={[
                ['Number', (row: Purchase) => row.purchase_number],
                ['Vendor', (row) => row.vendor.company],
                ['Bill', (row) => row.bill_number],
                ['Date', (row) => date(row.purchase_date)],
                ['Products', (row) => row.item_count],
                ['Total', (row) => row.total],
                ['Status', (row) => row.status],
              ]}
            />
            {newButton}
          </>
        }
      />
      <Card flush>
        <FilterTabs
          list={list}
          name="status"
          label="Status"
          tabs={[
            { value: '', label: 'All' },
            { value: 'draft', label: 'Drafts', count: totals.draft },
            { value: 'received', label: 'Received', count: totals.received },
            { value: 'cancelled', label: 'Cancelled', count: totals.cancelled },
          ]}
        />
        <FilterBar list={list} search="Search by number, bill or vendor" filters={[{ name: 'vendor_id', label: 'Vendor', all: 'All vendors', options: options.select('vendor') }]} dates />
        <DataTable
          caption="Purchases"
          list={list}
          columns={columns}
          rowKey={(row) => row.id}
          empty={<EmptyState compact icon={<ClipboardList />} title="No purchases yet" text="Record a supplier's bill, then receive it to raise the stock." action={newButton} />}
        />
      </Card>
    </>
  );
}
