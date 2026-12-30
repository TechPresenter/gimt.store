'use client';

import { ExternalLink, FileText, Pencil, Trash2 } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { dateTime } from '@/lib/format';
import { routes } from '@/lib/urls';
import type { AdminPage } from '@/types/admin';
import { RecordName, useDelete } from '../record';
import { openInStore, RowMenu } from '../row-menu';

/** Slug → address in the store. Other pages have no address yet. */
export const PAGE_PATHS: Record<string, string> = {
  about: routes.about,
  partnership: routes.partnership,
  terms: routes.terms,
  privacy: routes.privacy,
  'shipping-policy': routes.shippingPolicy,
  'returns-policy': routes.returnsPolicy,
};

export function PageList() {
  const list = useAdminList<AdminPage>('/cms/pages', { defaults: { sort: 'title' } });
  const { can } = useAdmin();
  const editable = can('cms', 'edit');
  const remove = useDelete();

  async function onDelete(row: AdminPage) {
    if (await remove(`/cms/pages/${row.id}`, 'page', row.title, 'The text cannot be brought back.')) list.reload();
  }

  const columns: AdminColumn<AdminPage>[] = [
    { key: 'title', header: 'Page', sort: 'title', phone: 'title', cell: (row) => <RecordName title={row.title} sub={PAGE_PATHS[row.slug] ?? 'No address in the store'} href={`/admin/cms/pages/${row.id}`} /> },
    { key: 'updated', header: 'Last change', from: 'lg', cell: (row) => <span className="whitespace-nowrap">{dateTime(row.updated_at)}</span> },
    { key: 'status', header: 'Status', phone: 'aside', cell: (row) => <StatusPill set="visible" value={row.is_active} /> },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => {
        const path = PAGE_PATHS[row.slug];
        return (
          <RowMenu
            name={row.title}
            items={[
              { label: editable ? 'Edit' : 'View details', icon: <Pencil size={16} />, href: `/admin/cms/pages/${row.id}` },
              !!path && row.is_active && { label: 'View in store', icon: <ExternalLink size={16} />, onSelect: () => openInStore(path) },
              !path && editable && { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(row) },
            ]}
          />
        );
      },
    },
  ];

  return (
    <>
      <PageHeader title="Pages" />
      <Card flush>
        <FilterBar list={list} search="Search pages" />
        <DataTable caption="Pages" list={list} columns={columns} rowKey={(row) => row.id} empty={<EmptyState compact icon={<FileText />} title="No pages" text="The pages of the store are missing. Please ask your developer to load the starting data." />} />
      </Card>
    </>
  );
}
