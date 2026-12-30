'use client';

import { ExternalLink, Pencil, Plus, SearchCheck, Trash2 } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { FormField, SwitchField, TextareaField, TextField } from '@/components/admin/kit/form';
import { ImagePicker } from '@/components/admin/kit/image-picker';
import { usePanel } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { date } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import type { SiteBootstrap } from '@/types/api';
import type { AdminSeoOverride } from '@/types/seo';
import { RecordName, useDelete, valuesFrom } from '../../catalog/record';
import { RecordPanel } from '../../catalog/record-panel';
import { openInStore, RowMenu } from '../../catalog/row-menu';
import { readable, shown, toPath, useCanEditSeo } from '../shared';
import { Previews } from './previews';
import { DESCRIPTION_MAX, descriptionWidth, TITLE_MAX, titleWidth } from '@/lib/text-width';
import { WidthMeter } from './width-meter';

const BLANK = { path: '', title: null as string | null, description: null as string | null, og_image: null as string | null, noindex: false };

export function OverrideList() {
  const list = useAdminList<AdminSeoOverride>('/seo/overrides', { defaults: { sort: 'path' } });
  const canEdit = useCanEditSeo();
  const remove = useDelete();
  const panel = usePanel<AdminSeoOverride>();

  async function onDelete(row: AdminSeoOverride) {
    if (await shown(remove(`/seo/overrides/${row.id}`, 'entry', row.path, 'The page uses its normal title and description again.'))) list.reload();
  }

  const columns: AdminColumn<AdminSeoOverride>[] = [
    { key: 'path', header: 'Address', sort: 'path', phone: 'title', cell: (row) => <RecordName title={readable(row.path)} sub={row.title} onOpen={() => panel.show(row)} /> },
    { key: 'description', header: 'Description', from: 'lg', className: 'max-w-md', cell: (row) => <span className="line-clamp-2">{row.description ?? 'Normal description'}</span> },
    { key: 'google', header: 'Search engines', phone: 'aside', cell: (row) => (row.noindex ? <TonePill tone="rose">Hidden</TonePill> : <TonePill tone="mint">Open</TonePill>) },
    { key: 'updated', header: 'Last change', from: 'xl', cell: (row) => <span className="whitespace-nowrap">{date(row.updated_at)}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <RowMenu
          name={row.path}
          items={[
            { label: canEdit ? 'Edit' : 'View details', icon: <Pencil size={16} />, onSelect: () => panel.show(row) },
            { label: 'View in store', icon: <ExternalLink size={16} />, onSelect: () => openInStore(row.path) },
            canEdit && { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(row) },
          ]}
        />
      ),
    },
  ];

  const add = canEdit && (
    <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
      Add address
    </Button>
  );

  return (
    <>
      <Card flush>
        <FilterBar list={list} search="Search by address or title">
          {add}
        </FilterBar>
        <DataTable
          caption="Special addresses"
          list={list}
          columns={columns}
          rowKey={(row) => row.id}
          empty={<EmptyState compact icon={<SearchCheck />} title="No special addresses" text="All pages use their own texts or their pattern. Add one only when that is not enough." action={add} />}
        />
      </Card>
      <OverridePanel key={panel.key} open={panel.open} onClose={panel.close} override={panel.item} onSaved={list.reload} />
    </>
  );
}

function OverridePanel({ open, onClose, override, onSaved }: { open: boolean; onClose: () => void; override: AdminSeoOverride | null; onSaved: () => void }) {
  const form = useAdminForm({
    initial: valuesFrom(BLANK, override),
    check: ({ path }): Record<string, string> => (toPath(path).startsWith('/') ? {} : { path: 'Enter an address that starts with /, such as /offers.' }),
    save: ({ path, ...values }) => {
      const body = { ...values, path: toPath(path) };
      return shown(override ? adminApi.put(`/seo/overrides/${override.id}`, body) : adminApi.post('/seo/overrides', body));
    },
    savedMessage: 'Saved. The shop shows it now.',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  const { path, title, description, og_image } = form.values;
  const { data: site } = useApi<SiteBootstrap>(open ? '/site' : null);
  return (
    <RecordPanel resource="seo" open={open} onClose={onClose} form={form} wide title={override ? readable(override.path) : 'Add address'}>
      <TextField form={form} name="path" label="Address" required placeholder="/offers" hint="The part after the name of the website, without anything after a question mark. / is the homepage." />
      <Previews store={site?.settings.store_name ?? ''} path={toPath(path) || '/'} title={title} description={description} image={og_image} />
      <TextField form={form} name="title" label="Title" maxLength={190} aside={title && <WidthMeter width={titleWidth(title)} max={TITLE_MAX} short={0.4} />} hint="Printed exactly like this. Leave empty to keep the normal title." />
      <TextareaField form={form} name="description" label="Description" rows={3} maxLength={320} aside={description && <WidthMeter width={descriptionWidth(description)} max={DESCRIPTION_MAX} short={0.45} />} />
      <FormField form={form} name="og_image" label="Picture for sharing" hint="Shown when somebody shares the page on WhatsApp or Facebook. 1200 × 630 fits best.">
        {(f) => <ImagePicker {...f} folder="misc" aspect="aspect-[1200/630]" className="max-w-80" />}
      </FormField>
      <SwitchField form={form} name="noindex" label="Hide from search engines" hint="Google takes the page out of its results after its next visit. Customers can still open it." />
    </RecordPanel>
  );
}
