'use client';

import { Archive, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '@/components/admin/kit/avatar';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DonutChart } from '@/components/admin/kit/charts';
import { RankList } from '@/components/admin/kit/rank-list';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { DateRangePicker } from '@/components/admin/kit/date-range-picker';
import { EntityMultiPicker, EntityPicker, ProductLine, ProductPicker, type PickedProduct } from '@/components/admin/kit/entity-picker';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { Form, FormField, FormLayout, FormSection, SaveBar, SelectField, SwitchField, TextareaField, TextField } from '@/components/admin/kit/form';
import { ImagePicker, ImagesPicker } from '@/components/admin/kit/image-picker';
import { DateInput, DateTimeInput, KeyValueInput, MoneyInput, NumberInput, SlugInput, StringListInput, TagsInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { RichTextEditor } from '@/components/admin/kit/rich-text-editor';
import { SlideOverForm, usePanel } from '@/components/admin/kit/slide-over';
import { SortableList } from '@/components/admin/kit/sortable-list';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { useToast } from '@/components/providers/toast';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { adminApi } from '@/lib/admin/api';
import { presetRange, type DateRange } from '@/lib/admin/dates';
import { STATUS_SETS, statusOptions, type StatusSet } from '@/lib/admin/status';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { inr, number } from '@/lib/format';
import type { AdminProductRow } from '@/types/admin';

export function AdminKit() {
  const [range, setRange] = useState<DateRange | null>(() => presetRange('30d'));
  return (
    <>
      <PageHeader title="Admin kit" crumbs={[{ label: 'Dashboard', href: '/admin' }, { label: 'Developers' }]} badge={<StatusPill set="post" value="draft" />} actions={<DateRangePicker value={range} onChange={setRange} anyTime="Any time" />} />
      <Tabs defaultValue="list">
        <TabList label="Parts" look="page" className="mb-4" tabs={[{ value: 'list', label: 'List' }, { value: 'form', label: 'Form' }, { value: 'display', label: 'Cards and charts' }]} />
        <TabPanel value="list">
          <ProductList />
        </TabPanel>
        <TabPanel value="form">
          <ProductForm />
        </TabPanel>
        <TabPanel value="display">
          <Display />
        </TabPanel>
      </Tabs>
    </>
  );
}

function ProductList() {
  const toast = useToast();
  const confirm = useConfirm();
  const options = useAdminOptions();
  const panel = usePanel<AdminProductRow>({ newFromUrl: true });
  const list = useAdminList<AdminProductRow, unknown, 'status' | 'category' | 'from' | 'to'>('/products', { filters: ['status', 'category', 'from', 'to'], defaults: { sort: 'newest' } });

  const columns: AdminColumn<AdminProductRow>[] = [
    { key: 'name', header: 'Product', phone: 'title', sort: 'name', cell: (row) => <ProductLine name={row.name} sku={row.sku} image={row.image} /> },
    { key: 'category', header: 'Category', from: 'xl', cell: (row) => row.category.name },
    { key: 'price', header: 'Price', align: 'right', sort: { asc: 'price_asc', desc: 'price_desc' }, cell: (row) => inr(row.price) },
    { key: 'stock', header: 'Stock', align: 'right', sort: { asc: 'stock_asc', desc: 'stock_desc' }, cell: (row) => number(row.stock_qty) },
    { key: 'status', header: 'Status', phone: 'aside', cell: (row) => <StatusPill set="product" value={row.status} /> },
    { key: 'actions', header: '', align: 'right', cell: (row) => <IconButton size="sm" label={`Edit ${row.name}`} icon={<Pencil size={16} />} onClick={() => panel.show(row)} /> },
  ];

  return (
    <Card flush>
      <FilterTabs list={list} name="status" label="Status" tabs={[{ value: '', label: 'All', count: list.meta?.total }, ...statusOptions('product')]} />
      <FilterBar list={list} search="Search by name, SKU or ISBN" filters={[{ name: 'category', label: 'Category', all: 'All categories', options: options.select('category') }]} dates>
        <ExportButton<AdminProductRow> name="products" list={list} columns={[['Name', (p) => p.name], ['SKU', (p) => p.sku], ['Price', (p) => p.price]]} />
        <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
          Open form
        </Button>
      </FilterBar>
      <DataTable
        caption="Products"
        columns={columns}
        list={list}
        rowKey={(row) => row.id}
        bulkActions={[
          { label: 'Show names', icon: <Archive size={16} />, run: async (rows) => toast.info(rows.map((row) => row.name).join(', ')) },
          { label: 'Ask first', danger: true, icon: <Trash2 size={16} />, run: (rows) => confirm({ title: `Delete ${rows.length} products?`, text: 'This is only a demonstration.', confirmLabel: 'Delete products', danger: true }) },
        ]}
      />
      <SamplePanel key={panel.key} open={panel.open} onClose={panel.close} product={panel.item} />
    </Card>
  );
}

function SamplePanel({ open, onClose, product }: { open: boolean; onClose: () => void; product: AdminProductRow | null }) {
  const form = useAdminForm({ initial: { name: product?.brand ?? '', kind: 'publisher', logo: null as string | null, is_active: true }, save: () => adminApi.post('/brands', { name: '' }), onSaved: onClose });
  return (
    <SlideOverForm open={open} onClose={onClose} title="Add publisher" form={form} saveLabel="Add publisher">
      <TextField form={form} name="name" label="Name" required />
      <SelectField form={form} name="kind" label="Kind" options={[{ value: 'publisher', label: 'Publisher' }, { value: 'brand', label: 'Brand' }]} />
      <FormField form={form} name="logo" label="Logo">{(f) => <ImagePicker {...f} folder="brands" />}</FormField>
      <SwitchField form={form} name="is_active" label="Active" hint="Shown in the store" />
    </SlideOverForm>
  );
}

const SAMPLE = {
  name: 'Indian Polity',
  slug: '',
  kind: 'book',
  price: 799 as number | null,
  weight: 450 as number | null,
  published_on: '2026-04-01' as string | null,
  starts_at: '2026-12-27T10:00:00+05:30' as string | null,
  short_description: '' as string | null,
  description: '<h2>About this book</h2><p>A <strong>complete</strong> guide with a <a href="/exam/upsc">link</a>.</p><ul><li>First</li><li>Second</li></ul>' as string | null,
  highlights: ['Covers the full syllabus', 'Solved papers'],
  tags: ['upsc', 'polity'],
  specs: [{ label: 'Pages', value: '800' }],
  category_id: null as number | null,
  author_ids: [] as number[],
  image: null as string | null,
  images: [] as { path: string; alt: string | null }[],
  product: null as PickedProduct | null,
  is_active: true,
  book: { isbn13: '9789355325303' as string | null },
};

function ProductForm() {
  const form = useAdminForm({ initial: SAMPLE, save: (values) => adminApi.post('/brands', { name: '', note: values.name }), savedMessage: 'Saved' });
  return (
    <Form form={form}>
      <FormLayout
        aside={
          <>
            <FormSection title="Visibility">
              <SwitchField form={form} name="is_active" label="Active" hint="Customers can see and buy it" />
              <FormField form={form} name="starts_at" label="Visible from">{(f) => <DateTimeInput {...f} />}</FormField>
            </FormSection>
            <FormSection title="Pictures">
              <FormField form={form} name="image" label="Main picture">{(f) => <ImagePicker {...f} folder="products" />}</FormField>
              <FormField form={form} name="images" label="More pictures">{(f) => <ImagesPicker {...f} folder="products" />}</FormField>
            </FormSection>
          </>
        }
      >
        <FormSection title="Basics" columns={2}>
          <TextField form={form} name="name" label="Name" required className="md:col-span-2" />
          <FormField form={form} name="slug" label="Web address">{(f) => <SlugInput {...f} from={form.values.name} prefix="/product/" />}</FormField>
          <SelectField form={form} name="kind" label="Type" options={['book', 'other']} />
          <FormField form={form} name="price" label="Selling price" required>{(f) => <MoneyInput {...f} />}</FormField>
          <FormField form={form} name="weight" label="Weight">{(f) => <NumberInput {...f} unit="g" />}</FormField>
          <FormField form={form} name="published_on" label="Published on">{(f) => <DateInput {...f} />}</FormField>
          <TextField form={form} name="book.isbn13" label="ISBN-13" inputMode="numeric" />
          <FormField form={form} name="category_id" label="Category" required>{(f) => <EntityPicker {...f} type="category" />}</FormField>
          <FormField form={form} name="author_ids" label="Authors">{(f) => <EntityMultiPicker {...f} type="author" allowCreate />}</FormField>
          <FormField form={form} name="product" label="Product of the deal" className="md:col-span-2">{(f) => <ProductPicker {...f} />}</FormField>
        </FormSection>
        <FormSection title="Texts">
          <TextareaField form={form} name="short_description" label="Short description" max={160} rows={3} />
          <FormField form={form} name="description" label="Description">{(f) => <RichTextEditor {...f} folder="products" />}</FormField>
          <FormField form={form} name="highlights" label="Highlights">{(f) => <StringListInput {...f} noun="highlight" />}</FormField>
          <FormField form={form} name="specs" label="Specifications">{(f) => <KeyValueInput {...f} suggestions={['Pages', 'Binding', 'Language']} />}</FormField>
          <FormField form={form} name="tags" label="Tags">{(f) => <TagsInput {...f} />}</FormField>
        </FormSection>
      </FormLayout>
      <SaveBar form={form} />
    </Form>
  );
}

function Display() {
  const [items, setItems] = useState(['Hero slider', 'Category strip', 'Bestsellers']);
  return (
    <div className="grid gap-4">
      <StatRow>
        <StatCard label="Orders" value="128" change={12.4} compare="vs the 30 days before" />
        <StatCard label="Net sales" value={inr(84250)} change={-3.1} compare="vs the 30 days before" />
        <StatCard label="Customers" value="412" change={null} />
        <StatCard label="Refunds" value={inr(1240)} />
      </StatRow>
      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Sales">
          <TrendChart label="Sample sales" series={[{ key: 'revenue', label: 'Revenue' }]} data={[40000, 90000, 65000, 120000].map((revenue, i) => ({ label: `Dec 0${i + 1}`, title: `Dec ${i + 1}, 2026`, values: { revenue } }))} />
        </ChartCard>
        <ChartCard title="Categories" viewAll="/admin">
          <DonutChart label="Sample categories" center="₹1L" centerNote="Total" slices={[{ name: 'Books', value: 60000, percent: 60 }, { name: 'Stationery', value: 30000, percent: 30 }, { name: 'Others', value: 10000, percent: 10 }]} />
        </ChartCard>
        <ChartCard title="States">
          <RankList label="Sales by state" rows={[{ name: 'Bihar', value: 48000, note: '60 orders' }, { name: 'Delhi', value: 21000, note: '31 orders' }, { name: 'Kerala', value: 4000, note: '5 orders' }]} />
        </ChartCard>
        <ChartCard title="Order of sections">
          <SortableList label="Sections" items={items} itemKey={(item) => item} itemLabel={(item) => item} onChange={setItems} className="space-y-2" itemClass="flex items-center gap-2 rounded-xl border border-line bg-surface p-2 pl-4">
            {(item, _, handle) => (
              <>
                <span className="flex-1 font-medium text-ink-900">{item}</span>
                {handle}
              </>
            )}
          </SortableList>
        </ChartCard>
      </div>
      <Card>
        <dl className="grid gap-3">
          {(Object.keys(STATUS_SETS) as StatusSet[]).map((set) => (
            <div key={set} className="flex flex-wrap items-center gap-2">
              <dt className="w-28 font-semibold text-ink-900">{set}</dt>
              {statusOptions(set).map(({ value }) => (
                <dd key={value}>
                  <StatusPill set={set} value={value} />
                </dd>
              ))}
            </div>
          ))}
        </dl>
        <div className="mt-4 flex gap-2">
          {['Ankit Sharma', 'Priya', 'नेहा कुमारी'].map((name) => (
            <Avatar key={name} name={name} size={40} />
          ))}
        </div>
      </Card>
    </div>
  );
}
