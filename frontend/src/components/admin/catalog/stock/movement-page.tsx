'use client';

import { History, X } from 'lucide-react';
import Link from 'next/link';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdmin } from '@/lib/admin/session';
import { statusOptions } from '@/lib/admin/status';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { cn } from '@/lib/cn';
import { dateTime, number } from '@/lib/format';
import type { StockMovement } from '@/types/admin';

const signed = (qty: number) => (qty > 0 ? `+${number(qty)}` : `−${number(-qty)}`);

export function MovementPage() {
  const list = useAdminList<StockMovement, unknown, 'type' | 'product_id' | 'from' | 'to'>('/inventory/movements', { filters: ['type', 'product_id', 'from', 'to'], defaults: { sort: 'newest' } });
  const { can } = useAdmin();
  const product = list.filters.product_id ? list.rows?.find((row) => String(row.product.id) === list.filters.product_id)?.product : undefined;

  /** The order or purchase behind a movement. */
  function reference({ ref, type }: StockMovement) {
    if (!ref) return null;
    const purchase = type === 'purchase' || ref.startsWith('PO');
    if (!can(purchase ? 'vendors' : 'orders')) return ref;
    return (
      <Link href={`/admin/${purchase ? 'purchases' : 'orders'}?q=${encodeURIComponent(ref)}`} className="font-semibold text-brand-700 hover:underline">
        {ref}
      </Link>
    );
  }

  const columns: AdminColumn<StockMovement>[] = [
    { key: 'date', header: 'Date', sort: { asc: 'oldest', desc: 'newest' }, cell: (row) => <span className="whitespace-nowrap">{dateTime(row.created_at)}</span> },
    {
      key: 'product',
      header: 'Product',
      phone: 'title',
      className: 'min-w-56',
      cell: (row) => (
        <button type="button" onClick={() => list.set({ product_id: String(row.product.id) })} title="Show only this product" className="text-left">
          <span className="block font-semibold text-ink-900 hover:text-brand-700">{row.product.name}</span>
          <span className="block text-xs font-normal text-ink-500">{row.product.sku}</span>
        </button>
      ),
    },
    { key: 'type', header: 'What happened', phone: 'aside', cell: (row) => <StatusPill set="movement" value={row.type} /> },
    { key: 'qty', header: 'Change', align: 'right', cell: (row) => <span className={cn('font-bold whitespace-nowrap', row.qty > 0 ? 'text-mint-ink' : 'text-rose')}>{signed(row.qty)}</span> },
    { key: 'balance', header: 'Stock after', align: 'right', cell: (row) => <span className="font-semibold text-ink-900">{number(row.balance_after)}</span> },
    { key: 'ref', header: 'Order or purchase', from: 'lg', cell: reference },
    { key: 'note', header: 'Note', from: 'xl', className: 'max-w-xs', cell: (row) => row.note ?? <span className="text-ink-500 md:hidden">None</span> },
    { key: 'by', header: 'By', from: 'xl', cell: (row) => row.by ?? <span className="text-ink-500">Store</span> },
  ];

  return (
    <>
      <PageHeader
        title="Stock history"
        crumbs={[{ label: 'Stock levels', href: '/admin/inventory' }]}
        actions={
          <ExportButton
            name="stock-history"
            list={list}
            columns={[
              ['Date', (row: StockMovement) => dateTime(row.created_at)],
              ['SKU', (row) => row.product.sku],
              ['Product', (row) => row.product.name],
              ['What happened', (row) => row.type],
              ['Change', (row) => row.qty],
              ['Stock after', (row) => row.balance_after],
              ['Order or purchase', (row) => row.ref],
              ['Note', (row) => row.note],
              ['By', (row) => row.by],
            ]}
          />
        }
      />
      <Card flush>
        {list.filters.product_id && (
          <div className="flex flex-wrap items-center gap-3 border-b border-line bg-brand-50/60 px-4 py-2.5 text-sm text-ink-900">
            <p>
              Only <strong>{product?.name ?? 'one product'}</strong>
            </p>
            <Button variant="ghost" size="sm" icon={<X size={15} />} onClick={() => list.set({ product_id: null })}>
              Show all products
            </Button>
          </div>
        )}
        <FilterBar list={list} search="Search by product, order or note" filters={[{ name: 'type', label: 'What happened', all: 'All changes', options: statusOptions('movement') }]} dates />
        <DataTable caption="Stock history" list={list} columns={columns} rowKey={(row) => row.id} empty={<EmptyState compact icon={<History />} title="No changes yet" text="Sales, purchases and corrections appear here." />} />
      </Card>
    </>
  );
}
