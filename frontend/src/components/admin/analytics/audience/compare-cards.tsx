'use client';

import { MonitorSmartphone, UserRoundCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { CHART_COLORS } from '@/components/admin/kit/chart-parts';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ErrorState } from '@/components/admin/kit/states';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { percent } from '@/lib/format';
import type { Dimension, ReportMetric, TrafficRow } from '@/types/analytics';
import { METRICS, show } from '../shared/names';
import { RowName } from '../shared/traffic-table';
import { useReport, type Traffic } from '../shared/use-traffic';

const COLUMNS: ReportMetric[] = ['bounce_rate', 'seconds', 'conversion_rate'];
/** Fewer visits than this say nothing about a rate. */
const FEW = 50;

/** Parts of all visits as one bar, and below it how the parts behave. `order` keeps every part in its place and colour. */
function Comparison({ rows, order, by, traffic, caption }: { rows: TrafficRow[]; order: string[]; by: Dimension; traffic: Traffic; caption: string }) {
  const sorted = order.flatMap((key) => rows.find((row) => row.key === key) ?? []);
  const colorOf = (key: string) => CHART_COLORS[order.indexOf(key)];
  const columns: AdminColumn<TrafficRow>[] = [
    {
      key: 'name',
      header: caption,
      phone: 'title',
      cell: (row) => (
        <span className="flex items-center gap-2.5">
          <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colorOf(row.key) }} />
          <RowName row={row} by={by} traffic={traffic} />
        </span>
      ),
    },
    {
      key: 'sessions',
      header: METRICS.sessions.label,
      align: 'right',
      phone: 'aside',
      cell: (row) => (
        <span className="leading-tight tabular-nums">
          <b className="block font-semibold text-ink-950">{percent(row.share, 1)}</b>
          <span className="block text-[12.5px] text-ink-500">{show('sessions', row.sessions)}</span>
        </span>
      ),
    },
    ...COLUMNS.map((metric): AdminColumn<TrafficRow> => ({ key: metric, header: METRICS[metric].label, align: 'right', from: metric === 'seconds' ? '2xl' : undefined, className: 'tabular-nums', cell: (row) => show(metric, row[metric]) })),
  ];
  return (
    <>
      <div aria-hidden className="mx-4.5 mb-3 flex h-3 gap-0.5 overflow-hidden rounded-full">
        {sorted.map((row) => (
          <span key={row.key} title={`${row.label}: ${percent(row.share, 1)}`} className="min-w-1 rounded-[2px]" style={{ width: `${row.share}%`, background: colorOf(row.key) }} />
        ))}
      </div>
      <DataTable caption={caption} columns={columns} rows={sorted} rowKey={(row) => row.key} />
    </>
  );
}

/** Says when phones do clearly worse than computers, because most people of an Indian shop come with a phone. */
function phoneAdvice(rows: TrafficRow[]): ReactNode {
  const [phone, computer] = ['phone', 'computer'].map((key) => rows.find((row) => row.key === key));
  if (!phone || !computer || phone.sessions < FEW || computer.sessions < FEW) return 'Phones and computers can be compared as soon as each has 50 visits in the period.';
  const [mine, other] = [phone.conversion_rate ?? 0, computer.conversion_rate ?? 0];
  if (mine < other * 0.85) return `On a phone ${show('conversion_rate', mine)} of the visits end with an order, on a computer ${show('conversion_rate', other)}. Go through an order on your own phone and look for what is difficult.`;
  if ((phone.bounce_rate ?? 0) > (computer.bounce_rate ?? 0) * 1.25) return `On a phone ${show('bounce_rate', phone.bounce_rate)} leave after the first page, on a computer ${show('bounce_rate', computer.bounce_rate)}. Look at your first pages on a phone: are they quick, and is the important part at the top?`;
  return mine <= other * 1.15 && 'The shop works about as well on a phone as on a computer.';
}

export function DeviceCard({ rows, traffic }: { rows: TrafficRow[]; traffic: Traffic }) {
  return (
    <ChartCard title="Phones and computers" icon={<MonitorSmartphone />} footer={rows.length > 0 && phoneAdvice(rows)} flush>
      {rows.length ? <Comparison rows={rows} order={['phone', 'computer', 'tablet']} by="device" traffic={traffic} caption="Device" /> : <EmptyState compact icon={<MonitorSmartphone />} title="Nothing in this period" className="my-auto" />}
    </ChartCard>
  );
}

export function VisitorCard({ traffic, isRecognised }: { traffic: Traffic; isRecognised?: boolean }) {
  const { data, error, loading, reload } = useReport<TrafficRow[]>('table', { ...traffic.query, by: 'visitor' });
  const link = (
    <Link href="/admin/analytics/settings" className="font-semibold text-brand-700 hover:underline">
      Counting
    </Link>
  );
  const note = isRecognised ? (
    <>Only visitors who allowed statistics are recognised. All others count as new each day, so the true share of returning visitors is higher.</>
  ) : data?.some((row) => row.key === 'returning') ? (
    <>“Recognise returning visitors” is switched off under {link}. Since then everybody counts as new each day.</>
  ) : (
    <>The shop knows a visitor for one day only. Somebody who comes back tomorrow counts as new, unless “Recognise returning visitors” is switched on under {link}.</>
  );
  return (
    <ChartCard title="New and returning" icon={<UserRoundCheck />} footer={note} flush>
      {error ? (
        <ErrorState compact message={error.message} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="mx-4.5 mb-4.5 h-36 rounded-xl" />
      ) : data.length ? (
        <div className={cn('transition-opacity', loading && 'opacity-60')}>
          <Comparison rows={data} order={['new', 'returning']} by="visitor" traffic={traffic} caption="Visitors" />
        </div>
      ) : (
        <EmptyState compact icon={<UserRoundCheck />} title="Nothing in this period" className="my-auto" />
      )}
    </ChartCard>
  );
}
