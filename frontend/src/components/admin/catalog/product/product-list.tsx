'use client';

import { Archive, CircleCheck, Copy, ExternalLink, FilePen, Package, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn, type BulkAction } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { statusOptions } from '@/lib/admin/status';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { errorMessage } from '@/lib/api-client';
import { inr, number, plural } from '@/lib/format';
import { routes } from '@/lib/urls';
import type { AdminProduct, AdminProductRow } from '@/types/admin';
import { openInStore, RowMenu } from '../row-menu';

const FLAGS = [
  { value: 'is_book', label: 'Books' },
  { value: 'is_combo', label: 'Combo packs' },
  { value: 'is_new', label: 'New arrivals' },
  { value: 'is_bestseller', label: 'Bestsellers' },
  { value: 'is_trending', label: 'Trending' },
  { value: 'is_featured', label: 'Featured' },
];

const stockState = (row: AdminProductRow) => (row.stock_qty <= 0 ? 'out' : row.stock_qty <= row.low_stock_threshold ? 'low' : 'in');

interface BulkResult {
  updated: number;
  deleted: number;
  archived: number;
}

export function ProductList() {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const options = useAdminOptions();
  const { can } = useAdmin();
  const editable = can('products', 'edit');
  const list = useAdminList<AdminProductRow>('/products', { filters: ['category', 'brand', 'type', 'stock', 'status', 'flag'], defaults: { sort: 'newest' } });

  async function duplicate(row: AdminProductRow) {
    try {
      const copy = await adminApi.post<AdminProduct>(`/products/${row.id}/duplicate`);
      toast.success('Copied as a draft. Change the name, SKU and price.');
      router.push(`/admin/products/${copy.id}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function remove(row: AdminProductRow) {
    let message = '';
    const done = await confirm({
      title: `Delete “${row.name}”?`,
      text: 'A product that is part of an order, a purchase or a combo is archived instead, so that the history stays complete. Otherwise it is deleted for good.',
      confirmLabel: 'Delete product',
      danger: true,
      run: async () => {
        message = (await adminApi.del<{ message: string }>(`/products/${row.id}`)).message;
      },
    });
    if (!done) return;
    toast.success(message);
    list.reload();
  }

  const send = (rows: AdminProductRow[], action: string) => adminApi.post<BulkResult>('/products/bulk', { ids: rows.map((row) => row.id), action });
  const setStatus = (action: 'activate' | 'draft' | 'archive', done: string) => async (rows: AdminProductRow[]) => {
    await send(rows, action);
    toast.success(`${plural(rows.length, 'product')} ${done}`);
    list.reload();
  };

  const bulkActions: BulkAction<AdminProductRow>[] = [
    { label: 'Activate', icon: <CircleCheck size={16} />, run: setStatus('activate', 'on sale') },
    { label: 'Move to draft', icon: <FilePen size={16} />, run: setStatus('draft', 'moved to drafts') },
    { label: 'Archive', icon: <Archive size={16} />, run: setStatus('archive', 'archived') },
    {
      label: 'Delete',
      icon: <Trash2 size={16} />,
      danger: true,
      run: async (rows) => {
        let result: BulkResult | null = null;
        const done = await confirm({
          title: `Delete ${plural(rows.length, 'product')}?`,
          text: 'Products that are part of an order, a purchase or a combo are archived instead. The others are deleted for good.',
          confirmLabel: 'Delete',
          danger: true,
          run: async () => {
            result = await send(rows, 'delete');
          },
        });
        if (!done || !result) return false;
        const { deleted, archived } = result as BulkResult;
        toast.success([deleted && `${number(deleted)} deleted`, archived && `${number(archived)} archived because they are in use`].filter(Boolean).join(', '));
        list.reload();
      },
    },
  ];

  const columns: AdminColumn<AdminProductRow>[] = [
    {
      key: 'name',
      header: 'Product',
      sort: 'name',
      phone: 'title',
      className: 'min-w-64',
      cell: (row) => (
        <Link href={`/admin/products/${row.id}`} className="group flex items-center gap-3">
          <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-white">
            {row.image ? <MediaImage src={row.image} alt="" width={48} height={48} className="size-full object-contain" /> : <Package aria-hidden size={20} className="text-ink-500" />}
          </span>
          <span className="min-w-0">
            <span className="line-clamp-2 font-semibold text-ink-900 group-hover:text-brand-700">{row.name}</span>
            <span className="mt-0.5 block text-xs font-normal break-all text-ink-500">
              {row.sku}
              {row.isbn13 && ` · ${row.isbn13}`}
            </span>
          </span>
        </Link>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      from: 'xl',
      cell: (row) => (
        <>
          <span className="block text-ink-900">{row.category.name}</span>
          {row.brand && <span className="block text-xs text-ink-500">{row.brand}</span>}
        </>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      align: 'right',
      sort: { asc: 'price_asc', desc: 'price_desc' },
      cell: (row) => (
        <>
          <span className="font-semibold whitespace-nowrap text-ink-900">{inr(row.price)}</span>
          {row.mrp > row.price && <span className="block text-xs whitespace-nowrap text-ink-500 line-through max-md:ml-1.5 max-md:inline">{inr(row.mrp)}</span>}
        </>
      ),
    },
    {
      key: 'stock',
      header: 'Stock',
      sort: { asc: 'stock_asc', desc: 'stock_desc' },
      cell: (row) =>
        row.type === 'digital' ? (
          <TonePill tone="blue">Digital</TonePill>
        ) : (
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <span className="min-w-7 text-right font-semibold text-ink-900">{number(row.stock_qty)}</span>
            <StatusPill set="stock" value={stockState(row)} />
          </span>
        ),
    },
    { key: 'sold', header: 'Sold', align: 'right', sort: 'best_selling', from: 'lg', cell: (row) => number(row.sold_count) },
    { key: 'status', header: 'Status', phone: 'aside', cell: (row) => <StatusPill set="product" value={row.status} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <RowMenu
          name={row.name}
          items={[
            { label: editable ? 'Edit' : 'View details', icon: <Pencil size={16} />, href: `/admin/products/${row.id}` },
            row.status === 'active' && { label: 'View in store', icon: <ExternalLink size={16} />, onSelect: () => openInStore(routes.product(row.slug)) },
            editable && { label: 'Duplicate', icon: <Copy size={16} />, onSelect: () => void duplicate(row) },
            editable && { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void remove(row) },
          ]}
        />
      ),
    },
  ];

  const byName = (type: 'category' | 'brand' | 'publisher') => options.entities(type).map((entry) => ({ value: String(entry.id), label: entry.group ? `${entry.group} › ${entry.name}` : entry.name }));

  return (
    <>
      <PageHeader
        title="Products"
        description={list.meta ? `${plural(list.meta.total, 'product')}${list.activeCount ? ' match your filters' : ' in the catalogue'}` : undefined}
        actions={
          <>
            <ExportButton name="products" path={`${list.path}/export`} query={list.query} />
            {editable && (
              <>
                <Button variant="outline" href="/admin/products/import" icon={<Upload size={16} />}>
                  Import
                </Button>
                <Button href="/admin/products/new" icon={<Plus size={17} />}>
                  Add product
                </Button>
              </>
            )}
          </>
        }
      />
      <Card flush>
        <FilterBar
          list={list}
          search="Search by name, SKU, ISBN or author"
          filters={[
            { name: 'category', label: 'Category', all: 'All categories', options: byName('category') },
            { name: 'brand', label: 'Brand or publisher', all: 'All brands', options: [...byName('brand'), ...byName('publisher')].sort((a, b) => a.label.localeCompare(b.label)) },
            { name: 'type', label: 'Type', all: 'All types', options: [{ value: 'physical', label: 'Shipped' }, { value: 'digital', label: 'Digital' }] },
            { name: 'stock', label: 'Stock', all: 'Any stock', options: statusOptions('stock') },
            { name: 'status', label: 'Status', all: 'Any status', options: statusOptions('product') },
            { name: 'flag', label: 'Shown as', all: 'All products', options: FLAGS },
          ]}
        />
        <DataTable
          caption="Products"
          list={list}
          columns={columns}
          rowKey={(row) => row.id}
          bulkActions={editable ? bulkActions : undefined}
          empty={<EmptyState compact icon={<Package />} title="No products yet" text="Add your first product, or import a list from Excel." action={editable && <Button href="/admin/products/new">Add product</Button>} />}
        />
      </Card>
    </>
  );
}
