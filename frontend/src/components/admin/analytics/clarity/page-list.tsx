'use client';

import { FileSearch, Flame } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type { DateRange } from '@/lib/admin/dates';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { number, percent } from '@/lib/format';
import type { ClarityPage, ClarityPagesMeta } from '@/types/clarity';
import { TROUBLE, troubleShare } from './names';

const COLUMNS: AdminColumn<ClarityPage>[] = [
  {
    key: 'page',
    header: 'Page',
    sort: 'path',
    phone: 'title',
    className: 'min-w-56 max-w-md',
    cell: (page) => (
      <span className="block min-w-0">
        <span className="block truncate font-medium">{page.title ?? page.path}</span>
        {page.title && <span className="block truncate text-[12.5px] font-normal text-ink-500">{page.path}</span>}
      </span>
    ),
  },
  { key: 'sessions', header: 'Visits', align: 'right', sort: 'sessions', phone: 'aside', className: 'tabular-nums', cell: (page) => <b className="font-semibold text-ink-950">{number(page.sessions)}</b> },
  { key: 'scroll', header: 'Scroll depth', align: 'right', sort: 'scroll', from: 'xl', className: 'tabular-nums', cell: (page) => (page.scroll === null ? '–' : percent(page.scroll, 0)) },
  ...(['rage', 'dead', 'quick_back', 'script_error'] as const).map((key): AdminColumn<ClarityPage> => ({ key, header: TROUBLE[key].label, align: 'right', sort: key, from: key === 'script_error' ? 'lg' : undefined, className: 'tabular-nums', cell: (page) => troubleShare(page, key) })),
  {
    key: 'heatmap',
    header: '',
    align: 'right',
    cell: (page) =>
      page.heatmap_url && (
        <a href={page.heatmap_url} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold text-accent-ink hover:bg-brand-50">
          <Flame size={15} aria-hidden /> Heatmap<span className="sr-only"> of {page.path} (opens Clarity in a new tab)</span>
        </a>
      ),
  },
];

/** Pages of the shop, the ones with the most trouble first. */
export function PageList({ range }: { range: DateRange }) {
  const list = useAdminList<ClarityPage, ClarityPagesMeta>('/analytics/clarity/pages', { fixed: { ...range }, defaults: { sort: 'trouble' } });
  return (
    <Card flush>
      <FilterBar list={list} search="Search by page or title">
        {list.meta?.is_cut && <p className="text-[13px] text-ink-600">Clarity sends 1,000 addresses a day at most, so rare pages can be missing.</p>}
        <ExportButton name="clarity-pages" path="/analytics/clarity/pages" query={{ ...list.query, format: 'csv' }} />
      </FilterBar>
      <DataTable caption="Pages in Clarity" columns={COLUMNS} list={list} rowKey={(page) => page.path} empty={<EmptyState compact icon={<FileSearch />} title="No pages in this period" text="Pages appear here with the first day that Clarity has counted." />} />
    </Card>
  );
}
