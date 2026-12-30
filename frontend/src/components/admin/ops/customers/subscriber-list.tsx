'use client';

import { Newspaper, Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { statusOptions } from '@/lib/admin/status';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { date } from '@/lib/format';
import type { Subscriber } from '@/types/admin';

export function SubscriberList() {
  const { can } = useAdmin();
  const confirm = useConfirm();
  const list = useAdminList<Subscriber, unknown, 'status'>('/subscribers', { filters: ['status'], defaults: { sort: 'newest' } });

  const remove = (subscriber: Subscriber) =>
    confirm({
      title: `Delete ${subscriber.email}?`,
      text: 'The address is removed from the list. The person can subscribe again on the website.',
      confirmLabel: 'Delete subscriber',
      danger: true,
      run: () => adminApi.del(`/subscribers/${subscriber.id}`).then(list.reload),
    });

  const columns: AdminColumn<Subscriber>[] = [
    { key: 'email', header: 'E-mail', phone: 'title', sort: 'email', cell: (s) => <span className="font-medium break-all">{s.email}</span> },
    { key: 'name', header: 'Name', cell: (s) => s.name ?? '–' },
    { key: 'source', header: 'Signed up on', cell: (s) => <span className="first-letter:uppercase">{s.source?.replaceAll('_', ' ') ?? 'Website'}</span> },
    { key: 'date', header: 'Date', sort: 'newest', className: 'whitespace-nowrap', cell: (s) => date(s.created_at) },
    { key: 'status', header: 'Status', phone: 'aside', cell: (s) => <StatusPill set="subscriber" value={s.status} /> },
  ];
  if (can('marketing', 'edit')) columns.push({ key: 'actions', header: '', align: 'right', cell: (s) => <IconButton size="sm" variant="danger" label={`Delete ${s.email}`} icon={<Trash2 size={16} />} onClick={() => void remove(s)} /> });

  return (
    <>
      <PageHeader title="Subscribers" />
      <Card flush>
        <FilterBar list={list} search="Search by e-mail or name" filters={[{ name: 'status', label: 'Status', all: 'All subscribers', options: statusOptions('subscriber') }]}>
          <ExportButton name="subscribers" path="/subscribers" query={{ ...list.query, format: 'csv' }} />
        </FilterBar>
        <DataTable caption="Subscribers" columns={columns} list={list} rowKey={(s) => s.id} empty={<EmptyState compact icon={<Newspaper />} title="No subscribers yet" text="The newsletter form is at the bottom of every page of the store." />} />
      </Card>
    </>
  );
}
