'use client';

import { Radio } from 'lucide-react';
import Link from 'next/link';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { LiveDot } from '@/components/admin/kit/live-dot';
import { ErrorState } from '@/components/admin/kit/states';
import { Skeleton } from '@/components/ui/skeleton';
import { number, plural } from '@/lib/format';
import { toQuery } from '@/lib/query';
import { MinuteBars } from '../live/minute-bars';
import type { useLive } from '../live/use-live';

const LIVE = '/admin/analytics/live';

export const LivePill = ({ active }: { active: number }) => (
  <Link href={LIVE} className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-mint-soft px-3.5 text-sm font-semibold text-mint-ink transition-shadow hover:shadow-card">
    <LiveDot />
    <span>
      <span className="tabular-nums">{number(active)}</span> on the website now
    </span>
  </Link>
);

/** People now, the pages of the last half hour and what is read most at this moment. */
export function LiveCard({ live: { data, error, reload } }: { live: ReturnType<typeof useLive> }) {
  return (
    <ChartCard title="Right now" icon={<Radio />} description="The last 30 minutes" viewAll={LIVE}>
      {data ? (
        <div className="flex flex-1 flex-col">
          <p className="mb-3 flex items-baseline gap-2.5">
            <span className="text-[40px] leading-none font-bold tracking-tight text-ink-950 tabular-nums">{number(data.active)}</span>
            <span className="text-[13px] text-ink-600">{data.active === 1 ? 'person' : 'people'} in the last five minutes</span>
          </p>
          <MinuteBars minutes={data.minutes} className="min-h-32!" />
          {data.pages.length > 0 && (
            <ul aria-label="Pages being read" className="mt-3 border-t border-line pt-2">
              {data.pages.slice(0, 3).map(({ path, title, people }) => (
                <li key={path}>
                  <Link href={`/admin/analytics/pages/detail${toQuery({ page_path: path })}`} className="flex min-h-8 items-center justify-between gap-4 text-[13px] text-ink-900 hover:text-brand-700">
                    <span title={title || path} className="truncate">
                      {title || path}
                    </span>
                    <span className="shrink-0 text-ink-600 tabular-nums">{plural(people, 'person', 'people')}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : error ? (
        <ErrorState compact message={error.message} onRetry={reload} />
      ) : (
        <Skeleton className="min-h-52 flex-1 rounded-xl" />
      )}
    </ChartCard>
  );
}
