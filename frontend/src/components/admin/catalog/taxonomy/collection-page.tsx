'use client';

import { ArrowUpDown, ExternalLink, Hand, Layers, Pencil, Plus, Trash2, WandSparkles } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ProductLine, ProductSearch } from '@/components/admin/kit/entity-picker';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { FormField, SwitchField, TextField, TextareaField } from '@/components/admin/kit/form';
import { ImagePicker } from '@/components/admin/kit/image-picker';
import { SlugInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { SortableList } from '@/components/admin/kit/sortable-list';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { RadioCards } from '@/components/ui/choice';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { slugify } from '@/lib/admin/slug';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { number, plural } from '@/lib/format';
import { routes } from '@/lib/urls';
import type { AdminCollection } from '@/types/admin';
import { ArrangePanel } from '../arrange-panel';
import { IconInput, LookTile, TintInput } from '../look-fields';
import { RecordName, useDelete, valuesFrom } from '../record';
import { RecordPanel } from '../record-panel';
import { openInStore, RowMenu } from '../row-menu';
import { SeoFields } from '../seo-fields';
import { useSlugOptions } from '../use-slug-options';
import { RuleBuilder, RulePreview, type Rules } from './rule-builder';

const BLANK = {
  name: '',
  slug: '',
  tagline: null as string | null,
  description: null as string | null,
  image: null as string | null,
  icon: null as string | null,
  tint: null as string | null,
  mode: 'rule' as AdminCollection['mode'],
  rules: { sort: 'popular' } as Rules,
  products: [] as NonNullable<AdminCollection['products']>,
  sort_order: 0,
  is_active: true,
  show_in_menu: true,
  seo_title: null as string | null,
  seo_description: null as string | null,
};

export function CollectionPage() {
  const list = useAdminList<AdminCollection>('/collections', { defaults: { sort: 'order' } });
  const { can } = useAdmin();
  const editable = can('categories', 'edit');
  const toast = useToast();
  const remove = useDelete();
  const panel = usePanel<AdminCollection>({ newFromUrl: true });
  const arrange = usePanel<null>();

  async function open(row: AdminCollection) {
    try {
      panel.show(row.mode === 'manual' ? await adminApi.get<AdminCollection>(`/collections/${row.id}`) : row);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  async function onDelete(row: AdminCollection) {
    if (await remove(`/collections/${row.id}`, 'collection', row.name, 'Its page stops working. The products stay as they are.')) list.reload();
  }

  const columns: AdminColumn<AdminCollection>[] = [
    { key: 'name', header: 'Collection', sort: 'name', phone: 'title', cell: (row) => <RecordName title={row.name} sub={row.tagline ?? routes.collection(row.slug)} tile={<LookTile {...row} size={42} />} onOpen={() => void open(row)} /> },
    { key: 'mode', header: 'Filled', from: 'lg', cell: (row) => <TonePill tone={row.mode === 'rule' ? 'brand' : 'blue'}>{row.mode === 'rule' ? 'Automatic' : 'Hand-picked'}</TonePill> },
    { key: 'products', header: 'Products', align: 'right', cell: (row) => <span className={row.product_count ? 'font-semibold text-ink-900' : 'font-semibold text-amber-ink'}>{number(row.product_count)}</span> },
    { key: 'menu', header: 'In menu', from: 'xl', cell: (row) => (row.show_in_menu ? 'Yes' : 'No') },
    { key: 'status', header: 'Status', phone: 'aside', cell: (row) => <StatusPill set="visible" value={row.is_active} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <RowMenu
          name={row.name}
          items={[
            { label: editable ? 'Edit' : 'View details', icon: <Pencil size={16} />, onSelect: () => void open(row) },
            row.is_active && { label: 'View in store', icon: <ExternalLink size={16} />, onSelect: () => openInStore(routes.collection(row.slug)) },
            editable && { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(row) },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Collections"
        actions={
          editable && (
            <>
              <Button variant="outline" icon={<ArrowUpDown size={16} />} onClick={() => arrange.show(null)}>
                Change order
              </Button>
              <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
                Add collection
              </Button>
            </>
          )
        }
      />
      <Card flush>
        <FilterBar list={list} search="Search collections" />
        <DataTable
          caption="Collections"
          list={list}
          columns={columns}
          rowKey={(row) => row.id}
          empty={<EmptyState compact icon={<Layers />} title="No collections yet" text="A collection can fill itself, for example with everything under ₹99." action={editable && <Button onClick={() => panel.show(null)}>Add collection</Button>} />}
        />
      </Card>
      <CollectionPanel key={panel.key} open={panel.open} onClose={panel.close} collection={panel.item} next={(list.meta?.total ?? 0) + 1} onSaved={list.reload} />
      <ArrangePanel<AdminCollection> key={`arrange-${arrange.key}`} open={arrange.open} onClose={arrange.close} onSaved={list.reload} title="Order of the collections" path="/collections" query={{ sort: 'order' }} label={(row) => row.name} />
    </>
  );
}

const bodyOf = ({ products, ...values }: typeof BLANK) => ({ ...values, product_ids: values.mode === 'manual' ? products.map((product) => product.id) : undefined });

function CollectionPanel({ open, onClose, collection, next, onSaved }: { open: boolean; onClose: () => void; collection: AdminCollection | null; next: number; onSaved: () => void }) {
  const { can } = useAdmin();
  const readOnly = !can('categories', 'edit');
  const options = useSlugOptions(open);
  const form = useAdminForm({
    initial: valuesFrom({ ...BLANK, sort_order: next }, collection as Partial<typeof BLANK> | null),
    check: (values) => {
      const problems: Record<string, string> = {};
      if (!values.name.trim()) problems.name = 'Enter a name.';
      if (values.mode === 'manual' && !values.products.length) problems.products = 'Choose at least one product.';
      return problems;
    },
    save: (values, saved) => (collection ? adminApi.put(`/collections/${collection.id}`, changes(bodyOf(saved), bodyOf(values))) : adminApi.post('/collections', bodyOf(values))),
    savedMessage: collection ? 'Collection saved' : 'Collection added',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  const { values, errors } = form;

  return (
    <RecordPanel resource="categories" wide open={open} onClose={onClose} form={form} title={collection?.name ?? 'Add collection'}>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField form={form} name="name" label="Name" required maxLength={120} placeholder="Under ₹99" />
        <FormField form={form} name="slug" label="Web address" hint={collection ? 'The old address keeps working.' : undefined}>
          {(f) => <SlugInput {...f} from={values.name} prefix="/collection/" />}
        </FormField>
      </div>
      <TextField form={form} name="tagline" label="Tagline" maxLength={200} />
      <RadioCards
        legend="How is it filled?"
        value={values.mode}
        onChange={(mode) => form.set('mode', mode)}
        className="sm:grid-cols-2"
        options={[
          { value: 'rule', title: 'Automatically', description: 'By conditions such as price or class', icon: <WandSparkles size={20} /> },
          { value: 'manual', title: 'By hand', description: 'You choose the products and their order', icon: <Hand size={20} /> },
        ]}
      />
      {values.mode === 'rule' ? (
        <>
          <RuleBuilder value={values.rules} onChange={(rules) => form.set('rules', rules)} options={options} errors={errors} disabled={readOnly} />
          <RulePreview rules={values.rules} options={options} />
        </>
      ) : (
        <FormField form={form} name="products" label={plural(values.products.length, 'product')}>
          {(f) => (
            <div className="space-y-3">
              {!readOnly && <ProductSearch label="Add a product" exclude={f.value.map((product) => product.id)} onPick={({ id, name, image }) => f.onChange([...f.value, { id, name, image }])} />}
              <SortableList label="Products of the collection" items={f.value} itemKey={(product) => product.id} itemLabel={(product) => product.name} onChange={f.onChange} disabled={readOnly} className="space-y-1.5" itemClass="flex items-center gap-2 rounded-xl border border-line bg-surface p-2">
                {(product, _, handle) => (
                  <>
                    <ProductLine name={product.name} image={product.image} className="flex-1" />
                    {handle}
                    {!readOnly && <IconButton size="sm" variant="danger" label={`Remove ${product.name}`} icon={<Trash2 size={16} />} onClick={() => f.onChange(f.value.filter((other) => other.id !== product.id))} />}
                  </>
                )}
              </SortableList>
            </div>
          )}
        </FormField>
      )}
      <div className="grid gap-4 rounded-xl border border-line p-4 sm:grid-cols-2">
        <SwitchField form={form} name="is_active" label="Visible in the store" />
        <SwitchField form={form} name="show_in_menu" label="Show in the menu" />
      </div>
      <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
        <FormField form={form} name="image" label="Picture">
          {(f) => <ImagePicker {...f} folder="collections" />}
        </FormField>
        <div className="grid content-start gap-4">
          <FormField form={form} name="icon" label="Icon" hint="Used where there is no picture.">
            {(f) => <IconInput {...f} />}
          </FormField>
          <FormField form={form} name="tint" label="Tile colour">
            {(f) => <TintInput {...f} />}
          </FormField>
        </div>
      </div>
      <TextareaField form={form} name="description" label="Introduction" rows={3} hint="Shown at the top of the page." />
      <h3 className="mt-2 text-base">Search engines</h3>
      <SeoFields form={form} path={routes.collection(slugify(values.slug || values.name) || '…')} title={values.name} description={values.description ?? values.tagline} />
    </RecordPanel>
  );
}
