'use client';

import { BookOpen, Check, CircleCheck, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { ApiError, errorMessage } from '@/lib/api-client';
import type { IsbnRow } from '@/types/admin';
import { checkIsbn, formatIsbn } from '../isbn';
import { IsbnInput } from '../isbn-input';

export function IsbnPage() {
  const list = useAdminList<IsbnRow, unknown, 'problem'>('/isbn', { filters: ['problem'], defaults: { sort: 'name' } });
  const { can } = useAdmin();
  const editable = can('books', 'edit');
  const [editing, setEditing] = useState<number | null>(null);

  const columns: AdminColumn<IsbnRow>[] = [
    {
      key: 'name',
      header: 'Book',
      sort: 'name',
      phone: 'title',
      className: 'md:w-2/5',
      cell: (row) => (
        <>
          <Link href={`/admin/products/${row.product_id}#book`} className="font-semibold text-ink-900 hover:text-brand-700">
            {row.name}
          </Link>
          <span className="mt-0.5 block text-xs font-normal text-ink-500">{[row.authors.join(', '), row.edition].filter(Boolean).join(' · ')}</span>
        </>
      ),
    },
    { key: 'publisher', header: 'Publisher', from: 'xl', cell: (row) => row.publisher ?? <span className="text-ink-500">Not set</span> },
    { key: 'year', header: 'Year', from: '2xl', cell: (row) => row.publication_year ?? <span className="text-ink-500">Not set</span> },
    {
      key: 'isbn',
      header: 'ISBN-13',
      className: 'min-w-64',
      cell: (row) =>
        editing === row.product_id ? (
          <IsbnEditor
            row={row}
            onClose={() => setEditing(null)}
            onSaved={(saved) => {
              setEditing(null);
              list.setRows((rows) => rows.map((other) => (other.product_id === saved.product_id ? saved : other)));
            }}
          />
        ) : (
          <span className="inline-flex flex-wrap items-center gap-2">
            {row.isbn13 ? (
              <>
                <span className="font-medium whitespace-nowrap text-ink-900 tabular-nums">{formatIsbn(row.isbn13)}</span>
                {!row.is_valid && <TonePill tone="rose">Wrong check digit</TonePill>}
                <CopyButton text={row.isbn13} />
              </>
            ) : (
              <TonePill tone="amber">Missing</TonePill>
            )}
          </span>
        ),
    },
    { key: 'isbn10', header: 'ISBN-10', from: 'lg', cell: (row) => (row.isbn10 ? <span className="tabular-nums">{row.isbn10}</span> : <span className="text-ink-500 md:hidden">None</span>) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        editable &&
        editing !== row.product_id && (
          <Button variant="outline" size="sm" onClick={() => setEditing(row.product_id)} aria-label={`${row.isbn13 ? 'Change' : 'Add'} the ISBN of ${row.name}`}>
            {row.isbn13 ? 'Change' : 'Add ISBN'}
          </Button>
        ),
    },
  ];

  return (
    <>
      <PageHeader title="ISBN manager" actions={<ExportButton name="isbn" list={list} columns={CSV} />} />
      <Card flush>
        <FilterTabs list={list} name="problem" label="Show" tabs={[{ value: '', label: 'All books' }, { value: 'missing', label: 'Missing' }, { value: 'invalid', label: 'Wrong number' }]} />
        <FilterBar list={list} search="Search by title, ISBN or publisher" />
        <DataTable
          caption="Books and their ISBN"
          list={list}
          columns={columns}
          rowKey={(row) => row.product_id}
          empty={
            list.filters.problem ? (
              <EmptyState compact icon={<CircleCheck />} title={list.filters.problem === 'missing' ? 'Every book has an ISBN' : 'Every ISBN is correct'} text="Nothing to do here." />
            ) : (
              <EmptyState compact icon={<BookOpen />} title="No books yet" text="Books you add under Products appear here." />
            )
          }
        />
      </Card>
    </>
  );
}

const CSV: [string, (row: IsbnRow) => string | number | null][] = [
  ['Title', (row) => row.name],
  ['ISBN-13', (row) => row.isbn13],
  ['ISBN-10', (row) => row.isbn10],
  ['Authors', (row) => row.authors.join(', ')],
  ['Publisher', (row) => row.publisher],
  ['Edition', (row) => row.edition],
  ['Year', (row) => row.publication_year],
];

function IsbnEditor({ row, onClose, onSaved }: { row: IsbnRow; onClose: () => void; onSaved: (row: IsbnRow) => void }) {
  const toast = useToast();
  const [value, setValue] = useState(row.isbn13 ?? row.isbn10);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    const { ok } = checkIsbn(value);
    // The message under the box already says what is wrong.
    if (!ok) return;
    const digits = (value ?? '').replace(/[^\dXx]/g, '');
    setSaving(true);
    setError(null);
    try {
      onSaved(await adminApi.patch<IsbnRow>(`/isbn/${row.product_id}`, digits.length === 10 ? { isbn13: null, isbn10: digits } : { isbn13: digits || null, isbn10: null }));
      toast.success(digits ? 'ISBN saved' : 'ISBN removed');
    } catch (cause) {
      setError(cause instanceof ApiError ? (Object.values(cause.fields)[0] ?? cause.message) : errorMessage(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      className="w-full"
    >
      <div className="flex items-start gap-1.5">
        <IsbnInput value={value} onChange={setValue} label={`ISBN of ${row.name}`} className="min-w-0 flex-1 md:min-w-52" placeholder="978…" disabled={saving} autoFocus />
        <IconButton type="submit" variant="outline" className="size-11" label="Save the ISBN" loading={saving} icon={<Check size={18} />} />
        <IconButton label="Cancel" className="size-11" icon={<X size={18} />} onClick={onClose} disabled={saving} />
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs font-medium text-rose">
          {error}
        </p>
      )}
    </form>
  );
}
