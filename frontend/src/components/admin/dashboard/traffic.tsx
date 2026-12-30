'use client';

import { ChartSpline } from 'lucide-react';
import Link from 'next/link';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { rangeText, type DateRange } from '@/lib/admin/dates';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import { duration, number, percent } from '@/lib/format';
import { toQuery } from '@/lib/query';
import type { AnalyticsOverview } from '@/types/analytics';
import { changeOf } from '../analytics/shared/use-traffic';
import { ChartCard } from '../kit/chart-card';
import { Delta } from '../kit/delta';
import { LiveDot } from '../kit/live-dot';
import { ErrorState } from '../kit/states';
import { TrendChart } from '../kit/trend-chart';

/** Visitors of the website in the period of the dashboard, from the shop's own statistics. */
export function TrafficCard({ range }: { range: DateRange }) {
  const { data, error, loading, reload } = useAdminData<AnalyticsOverview>('/analytics/overview', { ...range });
  const facts = data && [
    { label: 'Visitors', value: number(data.totals.visitors), change: changeOf(data.totals.visitors, data.before.visitors) },
    { label: 'Page views', value: number(data.totals.views), change: changeOf(data.totals.views, data.before.views) },
    { label: 'Average visit', value: data.totals.seconds === null ? '–' : duration(data.totals.seconds), change: changeOf(data.totals.seconds, data.before.seconds) },
    { label: 'Bounce rate', value: data.totals.bounce_rate === null ? '–' : percent(data.totals.bounce_rate, 1), change: changeOf(data.totals.bounce_rate, data.before.bounce_rate), inverse: true },
  ];

  return (
    <ChartCard
      title="Website traffic"
      icon={<ChartSpline />}
      viewAll={`/admin/analytics${toQuery({ ...range })}`}
      action={
        data && data.live > 0 ? (
          <Link href="/admin/analytics/live" className="ml-auto inline-flex min-h-8 items-center gap-2 rounded-full bg-mint-soft px-3 text-[13px] font-semibold text-mint-ink">
            <LiveDot /> {number(data.live)} now
          </Link>
        ) : undefined
      }
    >
      {error ? (
        <ErrorState compact message={error.message} onRetry={reload} />
      ) : !data || !facts ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : data.totals.sessions === 0 ? (
        <EmptyState compact icon={<ChartSpline />} title="No visits in this period" text="Everybody who opens the shop is counted here, without cookies." className="py-6!" />
      ) : (
        <div className={cn('flex flex-1 flex-col transition-opacity', loading && 'opacity-60')}>
          <dl className="mb-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
            {facts.map((fact) => (
              <div key={fact.label} className="min-w-0">
                <dt className="text-[12.5px] text-ink-600">{fact.label}</dt>
                <dd className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xl leading-tight font-bold tracking-tight text-ink-950 tabular-nums">
                  {fact.value}
                  {fact.change !== null && <Delta plain value={fact.change} inverse={fact.inverse} />}
                </dd>
              </div>
            ))}
          </dl>
          <TrendChart label={`Visitors, ${rangeText(range)}`} series={[{ key: 'visitors', label: 'Visitors' }]} data={data.series.map((point) => ({ label: point.label, title: point.title, values: { visitors: point.visitors }, before: point.before && { visitors: point.before.visitors } }))} compareLabel="Period before" className="min-h-52!" />
        </div>
      )}
    </ChartCard>
  );
}
