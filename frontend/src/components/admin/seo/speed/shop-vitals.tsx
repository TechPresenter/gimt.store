'use client';

import { Timer, Turtle, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ErrorState } from '@/components/admin/kit/states';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { addDays, today } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import { number, plural } from '@/lib/format';
import { toQuery } from '@/lib/query';
import type { AnalyticsState, VitalNumbers, VitalsReport } from '@/types/analytics';
import type { SeoFieldNumber } from '@/types/seo';
import { CountingNote } from '../../analytics/shared/frame';
import { readable, ShopLink } from '../shared';
import { METRICS } from './metrics';
import { Tips } from './tips';
import { HistoryCard, ON_DEVICE, RatedValue, VitalTiles, type CoreVital, type Device } from './vital-parts';

/** As long as the period of Google, so that both can be compared. */
const DAYS = 28;
/** The longest period that the report divides into weeks. */
const HISTORY_DAYS = 26 * 7;
/** Rows of the list before somebody asks for all. */
const SHOWN = 10;

const isMeasured = (vital: VitalNumbers): vital is VitalNumbers & SeoFieldNumber => vital.p75 !== null && vital.rating !== null;
const lastDays = (days: number) => ({ from: addDays(today(), 1 - days), to: today() });

/** Measured in the browsers of the visitors by the shop itself. */
export function ShopVitals({ device }: { device: Device }) {
  const report = useAdminData<VitalsReport, { state: AnalyticsState }>('/analytics/vitals', { ...lastDays(DAYS), device });
  const history = useAdminData<VitalsReport>('/analytics/vitals', { ...lastDays(HISTORY_DAYS), device });
  const { data, meta, error, loading, reload } = report;

  if (error) {
    return (
      <Card className="mb-4">
        <ErrorState compact message={error.message} onRetry={reload} />
      </Card>
    );
  }
  if (!data || !meta) return <Skeleton className="mb-4 h-60 rounded-panel" />;

  const numbers = data.metrics.filter(isMeasured);
  return (
    <>
      <CountingNote state={meta.state} />
      <div aria-busy={loading} className={cn('mb-4 grid grid-cols-[minmax(0,1fr)] gap-4 transition-opacity', loading && 'opacity-60')}>
        <ChartCard title="Measured by your shop" icon={<Users />} description={numbers.length ? `${plural(data.samples, 'page')} opened ${ON_DEVICE[device]} in the last ${DAYS} days` : undefined} help="Three out of four pages were at least as fast as shown here." flush>
          {numbers.length ? (
            <VitalTiles label="Speed measured by your shop" numbers={numbers} />
          ) : (
            <EmptyState compact icon={<Timer />} title={`No page was opened ${ON_DEVICE[device]} in the last ${DAYS} days`} text="Browsers measure the speed by themselves while people look at the shop. The first values appear after a few visits." />
          )}
        </ChartCard>
        {numbers.length > 0 && (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <HistoryCard title="Week by week" weeks={history.data?.series ?? []} />
              <Tips numbers={numbers} />
            </div>
            <SlowPages report={data} />
          </>
        )}
      </div>
    </>
  );
}

interface Row extends Record<CoreVital, number | null> {
  key: string;
  samples: number;
  /** null = a kind of page. */
  path: string | null;
  name: string;
}

function SlowPages({ report: { pages, kinds } }: { report: VitalsReport }) {
  const [view, setView] = useState<'pages' | 'kinds'>('pages');
  const [isWhole, setWhole] = useState(false);
  const canSeeVisits = useAdmin().can('analytics');
  const rows: Row[] = view === 'pages' ? pages.map((page) => ({ ...page, key: page.path, name: page.title || readable(page.path) })) : kinds.map((kind) => ({ ...kind, key: kind.kind, path: null, name: kind.label }));
  const value = (name: CoreVital): AdminColumn<Row> => ({ key: name, header: METRICS[name].label, align: 'right', cell: (row) => <RatedValue name={name} value={row[name]} /> });
  const columns: AdminColumn<Row>[] = [
    {
      key: 'page',
      header: view === 'pages' ? 'Page' : 'Kind of page',
      phone: 'title',
      cell: ({ path, name }) => (
        <span className="block max-w-xl">
          {path && canSeeVisits ? (
            <Link href={`/admin/analytics/pages/detail${toQuery({ page_path: path })}`} className="font-semibold break-words text-ink-950 hover:text-brand-700">
              {name}
            </Link>
          ) : (
            <span className="font-semibold break-words text-ink-950">{name}</span>
          )}
          {path && (
            <span className="mt-0.5 block text-xs">
              <ShopLink path={path} />
            </span>
          )}
        </span>
      ),
    },
    { key: 'samples', header: 'Opened', align: 'right', cell: (row) => <span className="tabular-nums">{number(row.samples)}</span> },
    value('lcp'),
    value('inp'),
    value('cls'),
  ];
  return (
    <ChartCard
      title={view === 'pages' ? 'Slowest pages' : 'Kinds of pages'}
      icon={<Turtle />}
      description={view === 'pages' ? 'Opened at least five times' : undefined}
      flush
      action={
        <ViewSwitch
          label="What the list shows"
          value={view}
          options={[
            { value: 'pages', label: 'Single pages' },
            { value: 'kinds', label: 'Kinds' },
          ]}
          onChange={setView}
        />
      }
      footer={
        rows.length > SHOWN && (
          <Button size="sm" variant="ghost" aria-expanded={isWhole} onClick={() => setWhole(!isWhole)}>
            {isWhole ? 'Show less' : `Show all ${rows.length}`}
          </Button>
        )
      }
    >
      <div className="border-t border-line">
        <DataTable caption="Speed by page" rows={isWhole ? rows : rows.slice(0, SHOWN)} columns={columns} rowKey={(row) => row.key} empty={<EmptyState compact icon={<Turtle />} title="Not enough visits yet" text="A page appears here when it was opened at least five times in 28 days." />} />
      </div>
    </ChartCard>
  );
}
