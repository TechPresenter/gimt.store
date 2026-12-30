'use client';

import { ExternalLink, Eye, EyeOff, FileText, Pencil, Plus, Trash2, UploadCloud } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ProductPicker, type PickedProduct } from '@/components/admin/kit/entity-picker';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { SwitchField, TextField } from '@/components/admin/kit/form';
import { PageHeader } from '@/components/admin/kit/page-header';
import { SlideOver, SlideOverForm, usePanel } from '@/components/admin/kit/slide-over';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { date, fileSize, number } from '@/lib/format';
import type { DigitalFile } from '@/types/admin';
import { EbookUpload, formatOf, SamplePill, useEbookActions } from '../ebook-files';
import { RecordName } from '../record';
import { RowMenu } from '../row-menu';

export function EbookPage() {
  const list = useAdminList<DigitalFile>('/ebooks/files', { defaults: { sort: 'newest' } });
  const { can } = useAdmin();
  const editable = can('books', 'edit');
  const upload = usePanel<null>({ newFromUrl: true });
  const edit = usePanel<DigitalFile>();
  const { update, remove } = useEbookActions(() => list.reload());

  const columns: AdminColumn<DigitalFile>[] = [
    {
      key: 'title',
      header: 'File',
      sort: 'title',
      phone: 'title',
      className: 'min-w-60',
      cell: (row) => (
        <RecordName
          title={row.title}
          sub={row.original_name}
          onOpen={() => edit.show(row)}
          tile={<span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-[11px] font-bold text-brand-700">{formatOf(row)}</span>}
        />
      ),
    },
    {
      key: 'product',
      header: 'E-book',
      cell: (row) => (
        <Link href={`/admin/products/${row.product_id}#files`} className="font-medium text-ink-900 hover:text-brand-700 hover:underline">
          {row.product_name}
        </Link>
      ),
    },
    { key: 'kind', header: 'Who gets it', from: 'lg', cell: (row) => <SamplePill file={row} /> },
    { key: 'size', header: 'Size', align: 'right', sort: 'size', from: 'xl', cell: (row) => <span className="whitespace-nowrap">{fileSize(row.size_bytes)}</span> },
    { key: 'downloads', header: 'Downloads', align: 'right', from: 'lg', cell: (row) => <span className="font-semibold text-ink-900">{number(row.download_count)}</span> },
    { key: 'date', header: 'Uploaded', from: '2xl', sort: 'newest', cell: (row) => <span className="whitespace-nowrap">{date(row.created_at)}</span> },
    { key: 'status', header: 'Status', phone: 'aside', cell: (row) => <StatusPill set="active" value={row.is_active} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        editable && (
          <RowMenu
            name={row.title}
            items={[
              { label: 'Edit', icon: <Pencil size={16} />, onSelect: () => edit.show(row) },
              { label: 'Open the e-book', icon: <ExternalLink size={16} />, href: `/admin/products/${row.product_id}#files` },
              { label: row.is_active ? 'Switch off' : 'Switch on', icon: row.is_active ? <EyeOff size={16} /> : <Eye size={16} />, onSelect: () => void update(row, { is_active: !row.is_active }, row.is_active ? 'File is hidden' : 'File is available') },
              { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void remove(row) },
            ]}
          />
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="E-book files"
        actions={
          editable && (
            <>
              <Button variant="outline" href="/admin/products/new" icon={<Plus size={17} />}>
                New e-book
              </Button>
              <Button icon={<UploadCloud size={17} />} onClick={() => upload.show(null)}>
                Upload file
              </Button>
            </>
          )
        }
      />
      <Card flush>
        <FilterBar list={list} search="Search by e-book, title or file name" />
        <DataTable
          caption="E-book files"
          list={list}
          columns={columns}
          rowKey={(row) => row.id}
          empty={<EmptyState compact icon={<FileText />} title="No files yet" text="Add an e-book product first, then upload its PDF or EPUB here." action={editable && <Button onClick={() => upload.show(null)}>Upload file</Button>} />}
        />
      </Card>
      {editable && <UploadPanel key={`upload-${upload.key}`} open={upload.open} onClose={upload.close} onUploaded={list.reload} />}
      <EditPanel key={edit.key} open={edit.open} onClose={edit.close} file={edit.item} onSaved={list.reload} />
    </>
  );
}

function UploadPanel({ open, onClose, onUploaded }: { open: boolean; onClose: () => void; onUploaded: () => void }) {
  const [product, setProduct] = useState<PickedProduct | null>(null);
  return (
    <SlideOver open={open} onClose={onClose} title="Upload e-book file" description="The file is stored safely and opens only for buyers, unless it is a free sample.">
      <EbookUpload
        productId={product?.id ?? null}
        onUploaded={() => {
          onUploaded();
          onClose();
        }}
      >
        {(error) => (
          <Field label="E-book" required error={error} hint="A product of the kind “E-book”.">
            <ProductPicker value={product} onChange={setProduct} />
          </Field>
        )}
      </EbookUpload>
    </SlideOver>
  );
}

function EditPanel({ open, onClose, file, onSaved }: { open: boolean; onClose: () => void; file: DigitalFile | null; onSaved: () => void }) {
  const form = useAdminForm({
    initial: { title: file?.title ?? '', is_sample: file?.is_sample ?? false, is_active: file?.is_active ?? true },
    check: ({ title }): Record<string, string> => (title.trim() ? {} : { title: 'Enter a title.' }),
    save: (values) => adminApi.patch(`/ebooks/files/${file?.id}`, values),
    savedMessage: 'File saved',
    onSaved: () => {
      onSaved();
      onClose();
    },
  });
  if (!file) return null;
  return (
    <SlideOverForm open={open} onClose={onClose} form={form} title={file.title} description={file.product_name}>
      <TextField form={form} name="title" label="Title" required maxLength={200} hint="Customers see it in their library." />
      <SwitchField form={form} name="is_sample" label="Free sample" hint="Anyone can open it on the product page." />
      <SwitchField form={form} name="is_active" label="Available" hint="When off, nobody can download it, buyers included." />
      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-soft p-4 text-sm">
        {[
          ['File', file.original_name],
          ['Size', `${formatOf(file)}, ${fileSize(file.size_bytes)}`],
          ['Downloads', number(file.download_count)],
          ['Uploaded', date(file.created_at)],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-ink-500">{label}</dt>
            <dd className="mt-0.5 font-medium break-all text-ink-900">{value}</dd>
          </div>
        ))}
      </dl>
    </SlideOverForm>
  );
}
