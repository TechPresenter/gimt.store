'use client';

import { ExternalLink, SearchX } from 'lucide-react';
import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { Delta } from '@/components/admin/kit/delta';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import type { RankRow } from '@/components/admin/kit/rank-list';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { cn } from '@/lib/cn';
import { number, percent } from '@/lib/format';
import { toQuery } from '@/lib/query';
import type { AnalyticsState, Dimension, ReportMetric, TableMeta, TrafficRow } from '@/types/analytics';
import { NothingCounted } from './frame';
import { DIMENSIONS, filterOf, metricLabel, RowIcon, show, UNKNOWN } from './names';
import { remember } from './toolbar';
import type { Traffic } from './use-traffic';

const USUAL: ReportMetric[] = ['sessions', 'visitors', 'views', 'bounce_rate', 'seconds', 'orders', 'conversion_rate'];
const PAGES: readonly Dimension[] = ['page', 'landing', 'exit'];
const isPageDimension = (by: Dimension) => PAGES.includes(by);
/** Details of one page, with the same period and filters. */
export const pageHref = (path: string, traffic: Traffic) => `/admin/analytics/pages/detail${toQuery({ page_path: path, ...traffic.query })}`;

/** Name of a row: opens the page it is about, or shows only the visits it stands for. */
export function RowName({ row, by, traffic }: { row: TrafficRow; by: Dimension; traffic: Traffic }) {
  const filter = filterOf(by);
  const text = (
    <span className="min-w-0">
      <span className="block truncate font-medium">{row.label}</span>
      {row.note && <span className="block truncate text-[12.5px] font-normal text-ink-500">{row.note}</span>}
    </span>
  );
  const look = 'flex min-w-0 items-center gap-2.5 text-left [&_svg]:size-4.25 [&_svg]:shrink-0';
  const icon = <RowIcon by={by} value={row.key} />;
  if (isPageDimension(by) && row.key) {
    return (
      <Link href={pageHref(row.key, traffic)} className={cn(look, 'hover:text-brand-700')}>
        {text}
      </Link>
    );
  }
  if (!filter) {
    return (
      <span className={look}>
        {icon}
        {text}
      </span>
    );
  }
  return (
    <button
      type="button"
      title={`Show only: ${row.label}`}
      onClick={() => {
        remember(filter, row);
        traffic.setFilter(filter, row.key || UNKNOWN);
      }}
      className={cn(look, 'hover:text-brand-700')}
    >
      {icon}
      {text}
    </button>
  );
}

interface TrafficTableProps {
  traffic: Traffic;
  by: Dimension;
  metrics?: ReportMetric[];
  /** The number the list begins with. */
  sort?: ReportMetric;
  perPage?: number;
  /** Instead of the usual text when there is nothing at all, usually <EmptyState compact />. */
  empty?: ReactNode;
  /** For a page without another report: gets the state of the counting for a <CountingNote>. */
  onState?: (state: AnalyticsState) => void;
}

/** Every value of one dimension with search, sorting, paging and a download. A click on a name filters all statistics by it. */
export function TrafficTable({ traffic, by, metrics = USUAL, sort = metrics[0], perPage, empty, onState }: TrafficTableProps) {
  const list = useAdminList<TrafficRow, TableMeta>('/analytics/table', { fixed: { ...traffic.query, by }, defaults: { sort }, perPage });
  const all = list.meta?.totals;
  const state = list.meta?.state;
  useEffect(() => {
    if (state) onState?.(state);
  }, [state, onState]);

  const columns: AdminColumn<TrafficRow>[] = [
    {
      key: 'name',
      header: DIMENSIONS[by],
      phone: 'title',
      // Long addresses are cut off instead of pushing the numbers out of the card.
      className: 'w-2/5 max-w-0 min-w-56',
      cell: (row) => <RowName row={row} by={by} traffic={traffic} />,
    },
    ...metrics.map(
      (metric, i): AdminColumn<TrafficRow> => ({
        key: metric,
        header: metricLabel(metric, by),
        align: 'right',
        sort: metric,
        from: i > 4 ? 'xl' : i > 2 ? 'lg' : undefined,
        phone: i === 0 ? 'aside' : undefined,
        // Many numbers fit beside the sidebar only when the least important one makes room.
        className: cn('tabular-nums', metric === 'seconds' && metrics.length > 5 && 'max-[1400px]:hidden'),
        cell: (row) =>
          i === 0 ? (
            <span className="inline-flex items-center justify-end gap-x-2 max-md:flex-wrap">
              {row.change !== null && metric === 'sessions' && <Delta plain value={row.change} />}
              <b className="font-semibold text-ink-950">{show(metric, row[metric])}</b>
              {all && metric === 'sessions' && <span className="w-11 text-right text-[12.5px] text-ink-500">{percent(row.share, 1)}</span>}
            </span>
          ) : (
            show(metric, row[metric])
          ),
      }),
    ),
  ];

  return (
    <>
      <FilterBar list={list} search={`Search: ${DIMENSIONS[by].toLowerCase()}`}>
        {all && (
          <p className="text-[13px] text-ink-600 max-lg:hidden">
            {number(list.meta?.total ?? 0)} rows, {number(all.sessions)} visits
          </p>
        )}
        <ExportButton name={`visits-${by}`} path="/analytics/table" query={{ ...list.query, format: 'csv' }} />
      </FilterBar>
      <DataTable caption={`Visits by ${DIMENSIONS[by].toLowerCase()}`} columns={columns} list={list} rowKey={(row) => row.key || 'unknown'} empty={state && !state.since ? <NothingCounted compact state={state} /> : (empty ?? <EmptyState compact icon={<SearchX />} title="Nothing in this period" text="Choose a longer period, or remove a filter." />)} />
    </>
  );
}

/** Rows of a report for <RankList>: visits, share, and a click that filters or opens the page. */
export function rankRows(rows: TrafficRow[], by: Dimension, traffic: Traffic, metric: 'sessions' | 'visitors' | 'views' = 'sessions'): RankRow[] {
  const filter = filterOf(by);
  return rows.map((row) => ({
    key: row.key || 'unknown',
    name: row.label,
    detail: isPageDimension(by) ? row.note : null,
    value: row[metric],
    note: percent(row.share, row.share < 10 ? 1 : 0),
    icon: RowIcon({ by, value: row.key }) ?? undefined,
    ...(isPageDimension(by) && row.key
      ? { href: pageHref(row.key, traffic) }
      : filter
        ? {
            onPick: () => {
              remember(filter, row);
              traffic.setFilter(filter, row.key || UNKNOWN);
            },
          }
        : {}),
  }));
}

/** Opens a page of the shop in a new tab. */
export const OpenInShop = ({ path }: { path: string }) => (
  <a href={path} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
    Open in the shop <ExternalLink size={14} aria-hidden />
    <span className="sr-only">(opens in a new tab)</span>
  </a>
);
