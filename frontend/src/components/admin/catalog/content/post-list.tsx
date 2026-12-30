'use client';

import { ExternalLink, Newspaper, Pencil, Plus, Trash2 } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { dateTime } from '@/lib/format';
import { routes } from '@/lib/urls';
import type { AdminBlogPost } from '@/types/admin';
import { RecordName, useDelete } from '../record';
import { openInStore, RowMenu } from '../row-menu';
import { useTotals } from '../use-totals';

const STATUSES = ['draft', 'published'] as const;

export const isPlanned = ({ status, published_at }: Pick<AdminBlogPost, 'status' | 'published_at'>) => status === 'published' && !!published_at && Date.parse(published_at) > Date.now();

export function PostList() {
  const list = useAdminList<AdminBlogPost, unknown, 'status'>('/cms/posts', { filters: ['status'], defaults: { sort: 'newest' } });
  const { totals, reload } = useTotals('/cms/posts', 'status', STATUSES);
  const { can } = useAdmin();
  const editable = can('cms', 'edit');
  const remove = useDelete();

  async function onDelete(row: AdminBlogPost) {
    if (!(await remove(`/cms/posts/${row.id}`, 'article', row.title, 'Its page stops working and the text cannot be brought back. To hide it, make it a draft instead.'))) return;
    list.reload();
    reload();
  }

  const columns: AdminColumn<AdminBlogPost>[] = [
    {
      key: 'title',
      header: 'Article',
      sort: 'title',
      phone: 'title',
      className: 'min-w-72',
      cell: (row) => (
        <RecordName
          title={row.title}
          sub={row.author_name}
          href={`/admin/cms/blog/${row.id}`}
          tile={
            <span className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-brand-50 text-brand-600">
              {row.cover ? <MediaImage src={row.cover} alt="" width={160} height={96} className="size-full object-cover" /> : <Newspaper size={20} aria-hidden />}
            </span>
          }
        />
      ),
    },
    { key: 'topic', header: 'Topic', from: 'lg', cell: (row) => row.topic ?? <span className="text-ink-500">None</span> },
    { key: 'date', header: 'Published', sort: 'newest', cell: (row) => <span className="whitespace-nowrap">{row.published_at ? dateTime(row.published_at) : 'Not yet'}</span> },
    { key: 'updated', header: 'Last change', from: '2xl', sort: 'updated', cell: (row) => <span className="whitespace-nowrap">{dateTime(row.updated_at)}</span> },
    { key: 'status', header: 'Status', phone: 'aside', cell: (row) => (isPlanned(row) ? <TonePill tone="blue">Planned</TonePill> : <StatusPill set="post" value={row.status} />) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      cell: (row) => (
        <RowMenu
          name={row.title}
          items={[
            { label: editable ? 'Edit' : 'View details', icon: <Pencil size={16} />, href: `/admin/cms/blog/${row.id}` },
            row.status === 'published' && !isPlanned(row) && { label: 'View in store', icon: <ExternalLink size={16} />, onSelect: () => openInStore(routes.post(row.slug)) },
            editable && { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void onDelete(row) },
          ]}
        />
      ),
    },
  ];

  const add = editable && (
    <Button href="/admin/cms/blog/new" icon={<Plus size={17} />}>
      Write article
    </Button>
  );

  return (
    <>
      <PageHeader title="Blog" actions={add} />
      <Card flush>
        <FilterTabs list={list} name="status" label="Status" tabs={[{ value: '', label: 'All' }, { value: 'published', label: 'Published', count: totals.published }, { value: 'draft', label: 'Drafts', count: totals.draft }]} />
        <FilterBar list={list} search="Search by title, topic or author" />
        <DataTable caption="Articles" list={list} columns={columns} rowKey={(row) => row.id} empty={<EmptyState compact icon={<Newspaper />} title="No articles yet" text="Start with a question students often ask you." action={add} />} />
      </Card>
    </>
  );
}
