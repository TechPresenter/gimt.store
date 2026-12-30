'use client';

import { Boxes, History, Pencil, Plus, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { NumberInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { errorMessage } from '@/lib/api-client';
import { inr, number } from '@/lib/format';
import type { InventoryRow } from '@/types/admin';
import { AdjustStock } from '../adjust-stock';
import { RowMenu } from '../row-menu';
import { useTotals } from '../use-totals';

const STATES = ['in', 'low', 'out'] as const;

export function InventoryPage() {
  const list = useAdminList<InventoryRow, unknown, 'state' | 'category'>('/inventory', { filters: ['state', 'category'], defaults: { sort: 'stock_asc' } });
  const { totals, reload } = useTotals('/inventory', 'state', STATES);
  const options = useAdminOptions();
  const { can, refresh } = useAdmin();
  const editable = can('inventory', 'edit');
  const panel = usePanel<InventoryRow>();

  function replace(row: InventoryRow) {
    list.setRows((rows) => rows.map((other) => (other.product_id === row.product_id ? row : other)));
    reload();
    refresh();
  }

  const columns: AdminColumn<InventoryRow>[] = [
    {
      key: 'name',
      header: 'Product',
      sort: 'name',
      phone: 'title',
      className: 'min-w-60',
      cell: (row) => (
        <Link href={`/admin/products/${row.product_id}#stock`} className="group flex items-center gap-3">
          <MediaImage src={row.image} alt="" width={44} height={44} className="size-11 shrink-0 rounded-lg border border-line bg-white object-contain" />
          <span className="min-w-0">
            <span className="line-clamp-2 font-semibold text-ink-900 group-hover:text-brand-700">{row.name}</span>
            <span className="block text-xs font-normal text-ink-500">{row.sku}</span>
          </span>
        </Link>
      ),
    },
    { key: 'category', header: 'Category', from: '2xl', cell: (row) => row.category },
    {
      key: 'stock',
      header: 'In stock',
      sort: { asc: 'stock_asc', desc: 'stock_desc' },
      cell: (row) => (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <span className="min-w-8 text-right text-base font-bold text-ink-900">{number(row.stock_qty)}</span>
          <StatusPill set="stock" value={row.state} />
        </span>
      ),
    },
    { key: 'threshold', header: 'Warn at', cell: (row) => (editable ? <Threshold key={row.low_stock_threshold} row={row} onSaved={replace} /> : number(row.low_stock_threshold)) },
    { key: 'sold', header: 'Sold in 30 days', align: 'right', from: 'xl', cell: (row) => number(row.sold_30d) },
    { key: 'cost', header: 'Cost', align: 'right', from: '2xl', cell: (row) => (row.cost_price === null ? <span className="text-ink-500">Not set</span> : inr(row.cost_price)) },
    { key: 'value', header: 'Stock value', align: 'right', from: 'lg', sort: 'value', cell: (row) => <span className="whitespace-nowrap">{inr(row.stock_value)}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <span className="inline-flex items-center gap-1">
          {editable && (
            <Button variant="outline" size="sm" icon={<SlidersHorizontal size={15} />} onClick={() => panel.show(row)}>
              Adjust
            </Button>
          )}
          <RowMenu
            name={row.name}
            items={[
              { label: 'Stock history', icon: <History size={16} />, href: `/admin/inventory/movements?product_id=${row.product_id}` },
              can('products') && { label: 'Open product', icon: <Pencil size={16} />, href: `/admin/products/${row.product_id}` },
            ]}
          />
        </span>
      ),
    },
  ];

  const count = (state: (typeof STATES)[number]) => (totals[state] === undefined ? '…' : number(totals[state]));

  return (
    <>
      <PageHeader
        title="Stock levels"
        actions={
          <>
            <ExportButton
              name="stock"
              list={list}
              columns={[
                ['SKU', (row: InventoryRow) => row.sku],
                ['Product', (row) => row.name],
                ['Category', (row) => row.category],
                ['In stock', (row) => row.stock_qty],
                ['Warn at', (row) => row.low_stock_threshold],
                ['Sold in 30 days', (row) => row.sold_30d],
                ['Cost price', (row) => row.cost_price],
                ['Stock value', (row) => row.stock_value],
              ]}
            />
            <Button variant="outline" href="/admin/inventory/movements" icon={<History size={16} />}>
              History
            </Button>
            {can('vendors', 'edit') && (
              <Button href="/admin/purchases/new" icon={<Plus size={17} />}>
                Record purchase
              </Button>
            )}
          </>
        }
      />
      <StatRow columns={3} className="mb-4">
        <StatCard label="In stock" value={count('in')} />
        <StatCard label="Low stock" value={count('low')} />
        <StatCard label="Out of stock" value={count('out')} />
      </StatRow>
      <Card flush>
        <FilterTabs
          list={list}
          name="state"
          label="Stock"
          tabs={[
            { value: '', label: 'All' },
            { value: 'out', label: 'Out of stock', count: totals.out },
            { value: 'low', label: 'Low stock', count: totals.low },
            { value: 'in', label: 'In stock', count: totals.in },
          ]}
        />
        <FilterBar list={list} search="Search by name, SKU or ISBN" filters={[{ name: 'category', label: 'Category', all: 'All categories', options: options.select('category') }]} />
        <DataTable
          caption="Stock levels"
          list={list}
          columns={columns}
          rowKey={(row) => row.product_id}
          empty={<EmptyState compact icon={<Boxes />} title="Nothing here" text="Shipped products appear here as soon as you add them." />}
        />
      </Card>
      <AdjustStock key={panel.key} open={panel.open} onClose={panel.close} product={panel.item} onSaved={replace} />
    </>
  );
}

/** Saves when the box loses focus or on Enter. */
function Threshold({ row, onSaved }: { row: InventoryRow; onSaved: (row: InventoryRow) => void }) {
  const toast = useToast();
  const [value, setValue] = useState<number | null>(row.low_stock_threshold);

  async function save() {
    if (value === null || value === row.low_stock_threshold) return setValue(row.low_stock_threshold);
    try {
      onSaved(await adminApi.patch<InventoryRow>(`/inventory/${row.product_id}`, { low_stock_threshold: value }));
      toast.success(`You will be warned at ${number(value)} pieces`);
    } catch (error) {
      setValue(row.low_stock_threshold);
      toast.error(errorMessage(error));
    }
  }

  return (
    <span onBlur={() => void save()} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLElement).blur()} className="inline-block w-20">
      <NumberInput value={value} onChange={setValue} label={`Warn at, for ${row.name}`} />
    </span>
  );
}
