'use client';

import { ChevronRight, ChevronsDownUp, ChevronsUpDown, SearchX, TableProperties } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { Delta } from '@/components/admin/kit/delta';
import { ErrorState } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { number, percent } from '@/lib/format';
import type { Credit, CustomReport, Dimension, ReportConfig, ReportMetric, TrafficRow } from '@/types/analytics';
import { CountingNote } from '../shared/frame';
import { LocationCredit } from '../shared/location-credit';
import { DIMENSIONS, isOfViews, metricLabel, METRICS, show } from '../shared/names';
import { RowName } from '../shared/traffic-table';
import { changeOf, MAX_DAYS, useReport, type Traffic } from '../shared/use-traffic';
import { addsUp, isTime, splitText } from './config';
import { ReportChart } from './report-chart';

const FIRST = 25;
/** The server gives no more below one row. */
const PARTS = 20;
const PLACES: readonly (Dimension | null)[] = ['country', 'region', 'city'];

interface ResultProps {
  config: ReportConfig;
  traffic: Traffic;
  onSort: (metric: ReportMetric) => void;
}

/** Chart and table. They stay on screen, a little paler, while the next answer is on its way. */
export function Result({ config, traffic, onSort }: ResultProps) {
  const { by, then, sort } = config;
  const [longFor, setLongFor] = useState('');
  const limit = isTime(by) || longFor === by ? MAX_DAYS : FIRST;
  const { data, meta, error, loading, reload } = useReport<CustomReport>('report', { ...traffic.query, by, then, sort: isTime(by) ? 'label' : sort, limit });
  // The rows on screen belong to the question before until the new answer is there.
  const [shown, setShown] = useState({ data, config });
  if (data && !loading && (shown.data !== data || shown.config !== config)) setShown({ data, config });

  if (error) {
    return (
      <Card>
        <ErrorState message={error.message} onRetry={reload} />
      </Card>
    );
  }
  if (!data || !shown.data) {
    return (
      <div role="status" aria-label="Loading the report" className="grid gap-4">
        <Skeleton className="h-80 rounded-panel" />
        <Skeleton className="h-96 rounded-panel" />
      </div>
    );
  }
  const answered = loading ? shown.config : config;
  return (
    <div className="min-w-0">
      {meta && <CountingNote state={meta.state} from={traffic.range.from} />}
      <div aria-busy={loading} className={cn('grid gap-4 transition-opacity', loading && 'opacity-60')}>
        {answered.chart !== 'none' && data.rows.length > 0 && <ReportChart config={answered} report={data} traffic={traffic} />}
        <ReportTable key={`${answered.by} ${answered.then}`} config={answered} report={data} traffic={traffic} credit={meta?.state.credit} onSort={onSort} onMore={data.is_cut && limit < MAX_DAYS ? () => setLongFor(by) : undefined} />
      </div>
    </div>
  );
}

/** A row of the table: the total, a row of the first level, or one of the second level below it. */
type Line = { id: string; row: TrafficRow | null; parent?: TrafficRow };

function ReportTable({ config, report, traffic, credit, onSort, onMore }: ResultProps & { report: CustomReport; credit?: Credit | null; onMore?: () => void }) {
  const { by, then, metrics, sort } = config;
  const { rows, totals, before } = report;
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const canOpen = !!then && rows.some((row) => row.parts?.length);
  const allOpen = canOpen && rows.every((row) => !row.parts?.length || open.has(row.key));
  const toggle = (key: string) => {
    const next = new Set(open);
    if (!next.delete(key)) next.add(key);
    setOpen(next);
  };
  const lines: Line[] = [{ id: 'total', row: null }, ...rows.flatMap((row): Line[] => [{ id: `:${row.key}`, row }, ...(open.has(row.key) ? (row.parts ?? []).map((part): Line => ({ id: `:${row.key}:${part.key}`, row: part, parent: row })) : [])])];

  const shares = !isTime(by) && addsUp(by, sort) && totals[sort] ? (row: TrafficRow) => ((row[sort] ?? 0) / totals[sort]!) * 100 : null;
  const columns: AdminColumn<Line>[] = [
    {
      key: 'name',
      header: then ? splitText(config) : DIMENSIONS[by],
      phone: 'title',
      className: 'w-2/5 max-w-0 min-w-44',
      cell: ({ row, parent }) => {
        if (!row) return <b className="font-semibold text-ink-950">All visits</b>;
        if (parent && then) {
          return (
            <span className="block pl-9.5">
              <span className="sr-only">{parent.label}: </span>
              <RowName row={row} by={then} traffic={traffic} />
            </span>
          );
        }
        if (!canOpen) return <RowName row={row} by={by} traffic={traffic} />;
        const isOpen = open.has(row.key);
        return (
          <span className="flex items-center gap-1.5">
            {row.parts?.length ? (
              <button type="button" aria-expanded={isOpen} aria-label={`${row.label}: split by ${DIMENSIONS[then!].toLowerCase()}`} onClick={() => toggle(row.key)} className="flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-600 hover:bg-brand-50 hover:text-brand-700">
                <ChevronRight size={17} aria-hidden className={cn('transition-transform', isOpen && 'rotate-90')} />
              </button>
            ) : (
              <span className="size-8 shrink-0" />
            )}
            <RowName row={row} by={by} traffic={traffic} />
          </span>
        );
      },
    },
    ...(shares
      ? [
          {
            key: 'share',
            header: `Share of ${METRICS[sort].label.toLowerCase()}`,
            className: 'w-32',
            phone: 'hide',
            cell: ({ row }) =>
              row && (
                <span className="flex items-center gap-2">
                  <span aria-hidden className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-track">
                    <span className="block h-full rounded-full" style={{ width: `${Math.min(100, shares(row))}%`, background: 'var(--chart-1)' }} />
                  </span>
                  <span className="w-11 shrink-0 text-right text-[12.5px] text-ink-600 tabular-nums">{percent(shares(row), 1)}</span>
                </span>
              ),
          } satisfies AdminColumn<Line>,
        ]
      : []),
    ...metrics.map((metric): AdminColumn<Line> => ({
      key: metric,
      header: metricLabel(metric, by),
      align: 'right',
      sort: metric,
      phone: metric === sort ? 'aside' : undefined,
      className: 'tabular-nums',
      cell: ({ row }) => {
        // The length of the visits is another number than the time on a page.
        const total = metric === 'seconds' && isOfViews(by) ? null : totals[metric];
        const change = row ? (metric === 'sessions' ? row.change : null) : changeOf(total, before[metric]);
        return (
          <span className={cn('inline-flex flex-col-reverse items-end leading-tight', metric !== sort && 'max-md:items-start')}>
            {change !== null && <Delta plain value={change} inverse={METRICS[metric].inverse} />}
            <span className={cn((!row || metric === sort) && 'font-semibold text-ink-950')}>{show(metric, row ? row[metric] : total)}</span>
          </span>
        );
      },
    })),
  ];

  return (
    <ChartCard
      title={splitText(config)}
      description={report.is_cut ? `The first ${number(rows.length)} rows` : `${number(rows.length)} ${rows.length === 1 ? 'row' : 'rows'}`}
      help={rows.some((row) => row.parts?.length === PARTS) ? `Below each row are its first ${PARTS} at most.` : undefined}
      icon={<TableProperties />}
      footer={credit && (PLACES.includes(by) || PLACES.includes(then)) && <LocationCredit credit={credit} />}
      action={
        canOpen && (
          <Button size="sm" variant="ghost" icon={allOpen ? <ChevronsDownUp size={15} /> : <ChevronsUpDown size={15} />} onClick={() => setOpen(new Set(allOpen ? [] : rows.map((row) => row.key)))}>
            {allOpen ? 'Close all' : 'Open all'}
          </Button>
        )
      }
      flush
    >
      {rows.length ? (
        <>
          {!addsUp(by, 'sessions') && <Alert className="mx-4.5 mb-4">One visit can open several of these, so it counts in several rows. The rows together are more than the total.</Alert>}
          <DataTable caption={`Report by ${splitText(config).toLowerCase()}`} columns={columns} rows={lines} rowKey={(line) => line.id} sort={sort} onSort={isTime(by) ? undefined : (metric) => onSort(metric as ReportMetric)} rowClass={({ row, parent }) => (!row ? 'bg-soft' : parent && 'text-[13px] text-ink-600')} />
          {onMore && (
            <div className="border-t border-line px-4.5 py-2.5 text-center">
              <Button variant="ghost" size="sm" onClick={onMore}>
                Show more rows
              </Button>
            </div>
          )}
        </>
      ) : (
        <EmptyState compact icon={<SearchX />} title="Nothing in this period" text={by === 'region' || by === 'city' ? 'States and cities are only known with the file for places, see Counting. Else choose a longer period, or remove a filter.' : 'Choose a longer period, or remove a filter.'} />
      )}
    </ChartCard>
  );
}
