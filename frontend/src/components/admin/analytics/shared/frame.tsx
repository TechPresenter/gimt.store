'use client';

import { ChartSpline } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/admin/kit/page-header';
import { ErrorState, PageSkeleton } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { shortDate } from '@/lib/admin/dates';
import { cn } from '@/lib/cn';
import type { AnalyticsState } from '@/types/analytics';
import { Toolbar } from './toolbar';
import { useTraffic, type useReport, type Traffic } from './use-traffic';

/** Page of the statistics that follows the period and the filters. */
export function AnalyticsPage({ title, children }: { title: string; children: (traffic: Traffic) => ReactNode }) {
  const traffic = useTraffic();
  return (
    <>
      <PageHeader title={title} />
      <Toolbar traffic={traffic} />
      {children(traffic)}
    </>
  );
}

interface ReportViewProps<T> {
  of: ReturnType<typeof useReport<T>>;
  /** First day of the report, for a note when single visits of that time are gone. */
  from?: string;
  children: (data: T) => ReactNode;
}

/** The main report of a page: skeleton, error, a hint when nothing is counted, and the numbers. */
export function ReportView<T>({ of: { data, meta, error, loading, reload }, from, children }: ReportViewProps<T>) {
  if (error) {
    return (
      <Card>
        <ErrorState message={error.message} onRetry={reload} />
      </Card>
    );
  }
  if (!data || !meta) return <PageSkeleton />;
  return (
    <>
      <CountingNote state={meta.state} from={from} />
      {meta.state.since ? (
        <div aria-busy={loading} className={cn('grid gap-4 transition-opacity', loading && 'opacity-60')}>
          {children(data)}
        </div>
      ) : (
        <Card>
          <NothingCounted state={meta.state} />
        </Card>
      )}
    </>
  );
}

export const NothingCounted = ({ state, compact }: { state: AnalyticsState; compact?: boolean }) => (
  <EmptyState
    compact={compact}
    icon={<ChartSpline />}
    title={state.is_on ? 'No visit was counted yet' : 'Visits are not counted'}
    text={state.is_on ? 'As soon as somebody opens the shop, the numbers appear here. Nothing has to be set up.' : 'Switch the counting on and the numbers appear here with the next visit.'}
  />
);

export function CountingNote({ state, from }: { state: AnalyticsState; from?: string }) {
  const settings = (
    <Link href="/admin/analytics/settings" className="font-semibold text-brand-700 hover:underline">
      Counting
    </Link>
  );
  if (!state.is_on) return <Alert tone="warning" title="Counting is switched off" className="mb-4">New visits are not counted until it is switched on again under {settings}.</Alert>;
  if (from && state.details_since && from < state.details_since) {
    return <Alert title={`Details begin on ${shortDate(state.details_since)}`} className="mb-4">Of older days only the totals are kept: they are part of the big numbers, but not of the lists, and are left out as soon as a filter is set. How long single visits are kept is chosen under {settings}.</Alert>;
  }
  if (state.is_public) return null;
  return <Alert title="The shop is not online yet" className="mb-4">It runs on your own computer, so your own visits are counted here. They are left out by themselves once the shop runs on its domain.</Alert>;
}
