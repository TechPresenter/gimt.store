'use client';

import { ExternalLink, Pencil, Plus, Trash2, UserPen } from 'lucide-react';
import { Avatar } from '@/components/admin/kit/avatar';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { FormField, SwitchField, TextField, TextareaField } from '@/components/admin/kit/form';
import { ImagePicker } from '@/components/admin/kit/image-picker';
import { SlugInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { changes, useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { useAdminOptions } from '@/lib/admin/use-admin-options';
import { plural } from '@/lib/format';
import { routes } from '@/lib/urls';
import type { AdminAuthor } from '@/types/admin';
import { RecordName, useDelete, valuesFrom } from '../record';
import { RecordPanel } from '../record-panel';
import { openInStore, RowMenu } from '../row-menu';

const BLANK = { name: '', slug: '', bio: null as string | null, photo: null as string | null, is_active: true };

export function AuthorPage() {
  const list = useAdminList<AdminAuthor>('/authors', { defaults: { sort: 'name' } });
  const { can } = useAdmin();
  const editable = can('books', 'edit');
  const options = useAdminOptions();
  const remove = useDelete();
  const panel = usePanel<AdminAuthor>({ newFromUrl: true });

  const refresh = () => {
    list.reload();
    void options.reload();
  };

  async function onDelete(row: AdminAuthor) {
    if (await remove(`/authors/${row.id}`, 'author', row.name, 'This works only when no book names this author.')) refresh();
  }

  const columns: AdminColumn<AdminAuthor>[] = [
    {
      key: 'name',
      header: 'Author',
      sort: 'name',
      phone: 'title',
      cell: (row) => <RecordName title={row.name} onOpen={() => panel.show(row)} tile={row.photo ? <MediaImage src={row.photo} alt="" width={40} height={40} className="size-10 shrink-0 rounded-full object-cover" /> : <Avatar name={row.name} />} />,
    },
    { key: 'bio', header: 'About', from: 'lg', phone: 'hide', className: 'max-w-md', cell: (row) => (row.bio ? <span className="line-clamp-2">{row.bio}</span> : <span className="text-ink-500">Not written yet</span>) },
    { key: 'products', header: 'Books', align: 'right', sort: 'products', cell: (row) => <span className="font-semibold text-ink-900">{plural(row.product_count, 'book')}</span> },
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
            row.is_active && { label: 'View in store', icon: <ExternalLink size={16} />, onSelect: () => openInStore(routes.author(row.slug)) },
            editable && { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(row) },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Authors"
        actions={
          editable && (
            <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
              Add author
            </Button>
          )
        }
      />
      <Card flush>
        <FilterBar list={list} search="Search authors" />
        <DataTable
          caption="Authors"
          list={list}
          columns={columns}
          rowKey={(row) => row.id}
          empty={<EmptyState compact icon={<UserPen />} title="No authors yet" text="Add them here, or while you edit a book." action={editable && <Button onClick={() => panel.show(null)}>Add author</Button>} />}
        />
      </Card>
      <AuthorPanel key={panel.key} open={panel.open} onClose={panel.close} author={panel.item} onSaved={refresh} />
    </>
  );
}

function AuthorPanel({ open, onClose, author, onSaved }: { open: boolean; onClose: () => void; author: AdminAuthor | null; onSaved: () => void }) {
  const form = useAdminForm({
    initial: valuesFrom(BLANK, author),
    check: ({ name }): Record<string, string> => (name.trim() ? {} : { name: 'Enter a name.' }),
    save: (values, saved) => (author ? adminApi.put(`/authors/${author.id}`, changes(saved, values)) : adminApi.post('/authors', values)),
    savedMessage: author ? `${author.name} saved` : 'Author added',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  return (
    <RecordPanel resource="books" open={open} onClose={onClose} form={form} title={author?.name ?? 'Add author'}>
      <TextField form={form} name="name" label="Name" required maxLength={120} />
      <FormField form={form} name="slug" label="Web address" hint={author ? 'The old address keeps working.' : undefined}>
        {(f) => <SlugInput {...f} from={form.values.name} prefix="/author/" />}
      </FormField>
      <FormField form={form} name="photo" label="Photo">
        {(f) => <ImagePicker {...f} folder="authors" className="max-w-40" />}
      </FormField>
      <TextareaField form={form} name="bio" label="About the author" rows={6} max={3000} hint="Who they are and what they are known for, in a few sentences." />
      <SwitchField form={form} name="is_active" label="Visible in the store" />
    </RecordPanel>
  );
}
