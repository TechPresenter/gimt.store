'use client';

import { ArrowRight, CornerDownRight, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { usePanel } from '@/components/admin/kit/slide-over';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { number } from '@/lib/format';
import type { AdminRedirect } from '@/types/seo';
import { RecordName, useDelete } from '../../catalog/record';
import { RowMenu } from '../../catalog/row-menu';
import { readable, ShopLink, useCanEditSeo } from '../shared';
import { ImportPanel } from './import-panel';
import { CODES, RedirectPanel, type RedirectDraft } from './redirect-panel';

export function RedirectList() {
  const list = useAdminList<AdminRedirect>('/seo/redirects', { defaults: { sort: 'newest' } });
  const canEdit = useCanEditSeo();
  const remove = useDelete();
  const panel = usePanel<RedirectDraft>();
  const [importing, setImporting] = useState(false);

  async function onDelete(row: AdminRedirect) {
    if (await remove(`/seo/redirects/${row.id}`, 'redirect', row.from_path, 'People who open the old address see “page not found” again.')) list.reload();
  }

  const columns: AdminColumn<AdminRedirect>[] = [
    { key: 'from', header: 'Old address', sort: 'path', phone: 'title', cell: (row) => <RecordName title={readable(row.from_path)} onOpen={() => panel.show(row)} /> },
    {
      key: 'to',
      header: 'Leads to',
      cell: (row) => (
        <span className="inline-flex items-start gap-2">
          <ArrowRight size={16} aria-hidden className="mt-0.5 shrink-0 text-brand-600" /> <ShopLink path={row.to_path} />
        </span>
      ),
    },
    { key: 'code', header: 'Kind', from: 'lg', cell: (row) => CODES.find((code) => code.value === String(row.code))?.label },
    { key: 'hits', header: 'Used', align: 'right', sort: 'hits', cell: (row) => <span className="font-semibold text-ink-900">{number(row.hits)}</span> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) =>
        canEdit && (
          <RowMenu
            name={row.from_path}
            items={[
              { label: 'Edit', icon: <Pencil size={16} />, onSelect: () => panel.show(row) },
              { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(row) },
            ]}
          />
        ),
    },
  ];

  const add = canEdit && (
    <Button icon={<Plus size={17} />} onClick={() => panel.show(null)}>
      Add redirect
    </Button>
  );

  return (
    <>
      <Card flush>
        <FilterBar list={list} search="Search by address">
          <ExportButton name="redirects" path="/seo/redirects" query={{ ...list.query, format: 'csv' }} />
          {canEdit && (
            <Button variant="outline" icon={<Upload size={16} />} onClick={() => setImporting(true)}>
              Import
            </Button>
          )}
          {add}
        </FilterBar>
        <DataTable caption="Redirects" list={list} columns={columns} rowKey={(row) => row.id} empty={<EmptyState compact icon={<CornerDownRight />} title="No redirects yet" text="Add one when a printed or shared link no longer works." action={add} />} />
      </Card>
      <RedirectPanel key={panel.key} open={panel.open} onClose={panel.close} redirect={panel.item} onSaved={list.reload} />
      {importing && <ImportPanel onClose={() => setImporting(false)} onDone={list.reload} />}
    </>
  );
}
