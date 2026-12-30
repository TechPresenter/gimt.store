'use client';

import { BadgeCheck, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { Avatar } from '@/components/admin/kit/avatar';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { FormField, SwitchField, TextField, TextareaField } from '@/components/admin/kit/form';
import { ImagePicker } from '@/components/admin/kit/image-picker';
import { NumberInput, SlugInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RadioCards } from '@/components/ui/choice';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { routes } from '@/lib/urls';
import type { AdminBrand } from '@/types/admin';
import { ProductCount, RecordName, useDelete, valuesFrom } from '../record';
import { RecordPanel } from '../record-panel';
import { openInStore, RowMenu } from '../row-menu';

const BLANK = {
  kind: 'brand' as AdminBrand['kind'],
  name: '',
  slug: '',
  logo: null as string | null,
  description: null as string | null,
  website: null as string | null,
  is_featured: false,
  is_active: true,
  sort_order: 0 as number | null,
};

export function BrandPage() {
  const list = useAdminList<AdminBrand, unknown, 'kind'>('/brands', { filters: ['kind'], defaults: { sort: 'name' } });
  const { can } = useAdmin();
  const editable = can('books', 'edit');
  const options = useAdminOptions();
  const remove = useDelete();
  const panel = usePanel<AdminBrand>({ newFromUrl: true });

  const refresh = () => {
    list.reload();
    void options.reload();
  };

  async function onDelete(row: AdminBrand) {
    if (await remove(`/brands/${row.id}`, row.kind, row.name, 'This works only when no product uses it. You can also hide it instead.')) refresh();
  }

  const columns: AdminColumn<AdminBrand>[] = [
    {
      key: 'name',
      header: 'Name',
      sort: 'name',
      phone: 'title',
      cell: (row) => (
        <RecordName
          title={row.name}
          sub={row.website?.replace(/^https?:\/\/(www\.)?|\/$/g, '')}
          onOpen={() => panel.show(row)}
          tile={row.logo ? <MediaImage src={row.logo} alt="" width={72} height={40} className="h-10 w-18 shrink-0 rounded-lg border border-line bg-white object-contain p-1" /> : <span className="flex w-18 shrink-0 justify-center"><Avatar name={row.name} /></span>}
        />
      ),
    },
    { key: 'kind', header: 'Kind', from: 'lg', cell: (row) => <TonePill tone={row.kind === 'brand' ? 'blue' : 'brand'}>{row.kind === 'brand' ? 'Brand' : 'Publisher'}</TonePill> },
    { key: 'products', header: 'Products', align: 'right', sort: 'products', cell: (row) => <ProductCount count={row.product_count} name={row.name} href={`/admin/products?brand=${row.id}`} /> },
    { key: 'featured', header: 'On homepage', from: 'xl', cell: (row) => (row.is_featured ? 'Yes' : 'No') },
    { key: 'status', header: 'Status', phone: 'aside', cell: (row) => <StatusPill set="visible" value={row.is_active} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <RowMenu
          name={row.name}
          items={[
            { label: editable ? 'Edit' : 'View details', icon: <Pencil size={16} />, onSelect: () => panel.show(row) },
            row.is_active && { label: 'View in store', icon: <ExternalLink size={16} />, onSelect: () => openInStore(routes.brand(row.slug)) },
            editable && { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(row) },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Brands and publishers"
        actions={
          editable && (
            <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
              Add brand
            </Button>
          )
        }
      />
      <Card flush>
        <FilterTabs list={list} name="kind" label="Kind" tabs={[{ value: '', label: 'All' }, { value: 'brand', label: 'Brands' }, { value: 'publisher', label: 'Publishers' }]} />
        <FilterBar list={list} search="Search brands and publishers" />
        <DataTable
          caption="Brands and publishers"
          list={list}
          columns={columns}
          rowKey={(row) => row.id}
          empty={<EmptyState compact icon={<BadgeCheck />} title="No brands yet" text="Add the brands and publishers you sell." action={editable && <Button onClick={() => panel.show(null)}>Add brand</Button>} />}
        />
      </Card>
      <BrandPanel key={panel.key} open={panel.open} onClose={panel.close} brand={panel.item} kind={list.filters.kind === 'publisher' ? 'publisher' : 'brand'} onSaved={refresh} />
    </>
  );
}

function BrandPanel({ open, onClose, brand, kind, onSaved }: { open: boolean; onClose: () => void; brand: AdminBrand | null; kind: AdminBrand['kind']; onSaved: () => void }) {
  const form = useAdminForm({
    initial: valuesFrom({ ...BLANK, kind }, brand),
    check: ({ name }): Record<string, string> => (name.trim() ? {} : { name: 'Enter a name.' }),
    save: (values, saved) => (brand ? adminApi.put(`/brands/${brand.id}`, changes(saved, values)) : adminApi.post('/brands', values)),
    savedMessage: brand ? `${brand.name} saved` : 'Added',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <RecordPanel resource="books" open={open} onClose={onClose} form={form} title={brand?.name ?? 'Add brand or publisher'}>
      <RadioCards legend="Kind" value={form.values.kind} onChange={(value) => form.set('kind', value)} className="grid-cols-2" options={[{ value: 'brand', title: 'Brand' }, { value: 'publisher', title: 'Publisher' }]} />
      <TextField form={form} name="name" label="Name" required maxLength={120} />
      <FormField form={form} name="slug" label="Web address" hint={brand ? 'The old address keeps working.' : undefined}>
        {(f) => <SlugInput {...f} from={form.values.name} prefix="/brand/" />}
      </FormField>
      <FormField form={form} name="logo" label="Logo" hint="On a white or transparent background. Without a logo the name is shown.">
        {(f) => <ImagePicker {...f} folder="brands" aspect="aspect-[16/9]" className="max-w-60" />}
      </FormField>
      <TextareaField form={form} name="description" label="About" rows={3} max={2000} />
      <TextField form={form} name="website" label="Website" type="url" maxLength={190} placeholder="https://" />
      <div className="grid gap-4 rounded-xl border border-line p-4">
        <SwitchField form={form} name="is_active" label="Visible in the store" />
        <SwitchField form={form} name="is_featured" label="Show on the homepage" hint="In the row of brand logos." />
      </div>
      <FormField form={form} name="sort_order" label="Position" hint="Smaller numbers come first in the store.">
        {(f) => <NumberInput {...f} className="max-w-32" />}
      </FormField>
    </RecordPanel>
  );
}
