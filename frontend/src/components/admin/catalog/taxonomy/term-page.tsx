'use client';

import { ArrowUpDown, ExternalLink, Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { FormField, SwitchField, TextField, TextareaField } from '@/components/admin/kit/form';
import { SlugInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { slugify } from '@/lib/admin/slug';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { number } from '@/lib/format';
import { termUrl } from '@/lib/urls';
import type { AdminTerm } from '@/types/admin';
import type { TermType } from '@/types/api';
import { ArrangePanel } from '../arrange-panel';
import { IconInput, LookTile, TintInput } from '../look-fields';
import { RecordName, useDelete, valuesFrom } from '../record';
import { RecordPanel } from '../record-panel';
import { openInStore, RowMenu } from '../row-menu';
import { SeoFields } from '../seo-fields';

const TYPES: Record<TermType, { many: string; one: string }> = {
  class: { many: 'Classes', one: 'class' },
  exam: { many: 'Exams', one: 'exam' },
  subject: { many: 'Subjects', one: 'subject' },
  course: { many: 'Courses', one: 'course' },
  board: { many: 'Boards', one: 'board' },
  language: { many: 'Languages', one: 'language' },
};
/** Only these have a page in the store; the others are filters. */
const hasPage = (type: TermType) => type === 'class' || type === 'exam' || type === 'course';

const BLANK = {
  name: '',
  slug: '',
  tagline: null as string | null,
  description: null as string | null,
  icon: null as string | null,
  tint: null as string | null,
  is_popular: false,
  is_active: true,
  sort_order: 0,
  seo_title: null as string | null,
  seo_description: null as string | null,
};

export function TermPage() {
  const list = useAdminList<AdminTerm, unknown, 'type'>('/terms', { filters: ['type'], defaults: { type: 'class', sort: 'order' }, perPage: 50 });
  const type = (list.filters.type in TYPES ? list.filters.type : 'class') as TermType;
  const { many, one } = TYPES[type];
  const { can } = useAdmin();
  const editable = can('categories', 'edit');
  const options = useAdminOptions();
  const remove = useDelete();
  const panel = usePanel<AdminTerm>();
  const arrange = usePanel<null>();

  const refresh = () => {
    list.reload();
    void options.reload();
  };

  async function onDelete(row: AdminTerm) {
    if (await remove(`/terms/${row.id}`, one, row.name, 'This works only when no product uses it. You can also hide it instead.')) refresh();
  }

  const columns: AdminColumn<AdminTerm>[] = [
    { key: 'name', header: 'Name', sort: 'name', phone: 'title', cell: (row) => <RecordName title={row.name} sub={row.tagline ?? row.slug} tile={<LookTile {...row} size={40} />} onOpen={() => panel.show(row)} /> },
    { key: 'products', header: 'Products', align: 'right', sort: 'products', cell: (row) => <span className={row.product_count ? 'font-semibold text-ink-900' : 'text-ink-500'}>{number(row.product_count)}</span> },
    { key: 'popular', header: 'Popular', from: 'lg', cell: (row) => (row.is_popular ? <TonePill tone="brand">Popular</TonePill> : 'No') },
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
            row.is_active && { label: 'View in store', icon: <ExternalLink size={16} />, onSelect: () => openInStore(termUrl(row.type, row.slug)) },
            editable && { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(row) },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Classes, exams and subjects"
        actions={
          editable && (
            <>
              <Button variant="outline" icon={<ArrowUpDown size={16} />} onClick={() => arrange.show(null)}>
                Change order
              </Button>
              <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
                Add {one}
              </Button>
            </>
          )
        }
      />
      <Card flush>
        <FilterTabs list={list} name="type" label="Type" tabs={(Object.keys(TYPES) as TermType[]).map((value) => ({ value, label: TYPES[value].many }))} />
        <FilterBar list={list} search={`Search ${many.toLowerCase()}`} />
        <DataTable
          caption={many}
          list={list}
          columns={columns}
          rowKey={(row) => row.id}
          empty={<EmptyState compact icon={<Tags />} title={`No ${many.toLowerCase()} yet`} text="Add the first one, then choose it in your products." action={editable && <Button onClick={() => panel.show(null)}>Add {one}</Button>} />}
        />
      </Card>
      <TermPanel key={panel.key} type={panel.item?.type ?? type} open={panel.open} onClose={panel.close} term={panel.item} next={(list.meta?.total ?? 0) + 1} onSaved={refresh} />
      <ArrangePanel<AdminTerm> key={`arrange-${arrange.key}`} open={arrange.open} onClose={arrange.close} onSaved={refresh} title={`Order of the ${many.toLowerCase()}`} path="/terms" query={{ type, sort: 'order' }} label={(row) => row.name} />
    </>
  );
}

function TermPanel({ open, onClose, term, type, next, onSaved }: { open: boolean; onClose: () => void; term: AdminTerm | null; type: TermType; next: number; onSaved: () => void }) {
  const { one } = TYPES[type];
  const form = useAdminForm({
    initial: valuesFrom({ ...BLANK, sort_order: next }, term),
    check: ({ name }): Record<string, string> => (name.trim() ? {} : { name: 'Enter a name.' }),
    save: (values, saved) => (term ? adminApi.put(`/terms/${term.id}`, changes(saved, values)) : adminApi.post('/terms', { ...values, type })),
    savedMessage: term ? `${term.name} saved` : `New ${one} added`,
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  const { values } = form;
  const path = termUrl(type, slugify(values.slug || values.name) || '…');
  return (
    <RecordPanel resource="categories" open={open} onClose={onClose} form={form} title={term?.name ?? `Add ${one}`} description={hasPage(type) ? 'It has its own page in the store.' : 'It is a filter in the shop.'}>
      <TextField form={form} name="name" label="Name" required maxLength={100} />
      <FormField form={form} name="slug" label="Web address" hint={term ? 'The old address keeps working.' : undefined}>
        {(f) => <SlugInput {...f} from={values.name} prefix={hasPage(type) ? `/${type}/` : `/shop?${type}=`} />}
      </FormField>
      <TextField form={form} name="tagline" label="Tagline" maxLength={160} />
      <div className="grid gap-4 rounded-xl border border-line p-4">
        <SwitchField form={form} name="is_active" label="Visible in the store" />
        <SwitchField form={form} name="is_popular" label="Popular" hint="Shown first in menus and suggestions." />
      </div>
      <FormField form={form} name="icon" label="Icon">
        {(f) => <IconInput {...f} />}
      </FormField>
      <FormField form={form} name="tint" label="Tile colour">
        {(f) => <TintInput {...f} />}
      </FormField>
      {hasPage(type) && (
        <>
          <TextareaField form={form} name="description" label="Introduction" rows={3} hint="Shown at the top of the page." />
          <h3 className="mt-2 text-base">Search engines</h3>
          <SeoFields form={form} path={path} title={values.name} description={values.description ?? values.tagline} />
        </>
      )}
    </RecordPanel>
  );
}
