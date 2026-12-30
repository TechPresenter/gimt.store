'use client';

import { DatabaseZap, FileSearch } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { usePanel } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import type { AdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import type { SeoIndexing, SeoIndexPage } from '@/types/seo';
import { readable, useCanEditSeo } from '../shared';
import { groupOf, KINDS, stateOf } from './names';
import { PagePanel } from './page-panel';

export type PageFilter = 'state' | 'kind';

interface PageTableProps {
  list: AdminList<SeoIndexPage, PageFilter>;
  data: SeoIndexing;
  /** A page was checked, so the numbers above changed too. */
  onChecked: () => void;
}

export function PageTable({ list, data: { states, kinds, pages, is_connected }, onChecked }: PageTableProps) {
  const canAsk = useCanEditSeo() && is_connected;
  const toast = useToast();
  const panel = usePanel<SeoIndexPage>();
  const [asking, setAsking] = useState<number | null>(null);
  // The panel follows the row, so that a new answer of Google shows up in it.
  const open = panel.item && (list.rows?.find(({ id }) => id === panel.item?.id) ?? panel.item);

  async function ask(page: SeoIndexPage) {
    setAsking(page.id);
    try {
      const answer = await adminApi.post<SeoIndexPage>(`/seo/indexing/pages/${page.id}/check`);
      list.setRows((rows) => rows.map((row) => (row.id === answer.id ? answer : row)));
      toast.success(answer.state === 'indexed' ? 'Google has this page in its index' : answer.state === page.state ? 'Google’s answer is the same as before' : 'Google gave a new answer');
      onChecked();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setAsking(null);
    }
  }

  const columns: AdminColumn<SeoIndexPage>[] = [
    {
      key: 'path',
      header: 'Page',
      sort: 'path',
      phone: 'title',
      className: 'max-w-md',
      cell: (page) => (
        <button type="button" onClick={() => panel.show(page)} className="group block w-full text-left">
          <span className="block font-semibold wrap-anywhere text-ink-950 group-hover:text-brand-700 group-hover:underline">{page.name || readable(page.path)}</span>
          {page.name && <span className="mt-0.5 line-clamp-1 text-xs break-all text-ink-500">{readable(page.path)}</span>}
        </button>
      ),
    },
    {
      key: 'state',
      header: 'State',
      sort: 'state',
      cell: ({ state }) => {
        const info = stateOf(states, state);
        return <TonePill tone={info ? groupOf(info).tone : 'gray'} className="leading-tight! whitespace-normal!">{info?.title ?? 'Changed just now'}</TonePill>;
      },
    },
    { key: 'kind', header: 'Kind', from: 'xl', cell: ({ kind }) => KINDS[kind] ?? kind },
    { key: 'crawled', header: 'Last visit of Google', sort: 'crawled', cell: ({ crawled_at, checked_at }) => (crawled_at ? timeAgo(crawled_at) : <span className="text-ink-500">{checked_at ? 'never' : 'not known'}</span>) },
    { key: 'checked', header: 'Checked', sort: 'checked', from: 'lg', cell: ({ checked_at }) => (checked_at ? timeAgo(checked_at) : <span className="text-ink-500">not yet</span>) },
  ];
  if (canAsk) {
    columns.push({
      key: 'ask',
      header: '',
      align: 'right',
      cell: (page) => (
        <Button size="sm" variant="outline" icon={<FileSearch size={15} />} loading={asking === page.id} disabled={asking !== null} aria-label={`Ask Google now about ${page.name || page.path}`} onClick={() => void ask(page)}>
          Ask now
        </Button>
      ),
    });
  }

  return (
    <Card flush className="rounded-panel!">
      <FilterTabs list={list} name="state" label="State of the pages" tabs={[{ value: '', label: 'All', count: pages }, ...states.map(({ state, title, count }) => ({ value: state, label: title, count }))]} />
      <FilterBar list={list} search="Search by name or address" filters={[{ name: 'kind', label: 'Kind of page', all: 'All kinds of pages', options: kinds.map(({ kind }) => ({ value: kind, label: KINDS[kind] ?? kind })) }]}>
        <ExportButton name="indexing" path={list.path} query={{ ...list.query, format: 'csv' }} />
      </FilterBar>
      <DataTable caption="Pages of the sitemap and their state in Google" list={list} columns={columns} rowKey={({ id }) => id} empty={<EmptyState compact icon={<DatabaseZap />} title="No pages yet" text="The pages of the sitemap are listed here after the first check." />} />
      {open && <PagePanel key={panel.key} open={panel.open} onClose={panel.close} page={open} states={states} isAsking={asking === open.id} onAsk={canAsk ? () => void ask(open) : undefined} />}
    </Card>
  );
}
