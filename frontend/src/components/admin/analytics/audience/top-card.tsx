'use client';

import { AppWindow, ArrowRight, SearchX } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { RankList } from '@/components/admin/kit/rank-list';
import { ErrorState } from '@/components/admin/kit/states';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { number } from '@/lib/format';
import type { Dimension, TrafficRow } from '@/types/analytics';
import { reportHref } from '../reports/config';
import { DIMENSIONS } from '../shared/names';
import { rankRows } from '../shared/traffic-table';
import { useReport, type Traffic } from '../shared/use-traffic';

interface TopCardProps {
  title: string;
  icon: ReactNode;
  by: Dimension;
  traffic: Traffic;
  action?: ReactNode;
}

/** The eight most frequent values of one dimension; the report has all of them, with more numbers. */
export function TopCard({ title, icon, by, traffic, action }: TopCardProps) {
  const { data, error, loading, reload } = useReport<TrafficRow[]>('table', { ...traffic.query, by, sort: 'sessions', per_page: 8 });
  const all = reportHref({ by, metrics: ['sessions', 'visitors', 'bounce_rate', 'seconds', 'conversion_rate'] }, traffic);
  return (
    <ChartCard
      title={title}
      icon={icon}
      action={action}
      footer={
        <Link href={all} className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
          Open as a report <ArrowRight size={14} aria-hidden />
        </Link>
      }
    >
      {error ? (
        <ErrorState compact message={error.message} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-72 rounded-xl" />
      ) : data.length ? (
        <RankList label={`Visits by ${DIMENSIONS[by].toLowerCase()}`} rows={rankRows(data, by, traffic)} format={number} className={cn('transition-opacity', loading && 'opacity-60')} />
      ) : (
        <EmptyState compact icon={<SearchX />} title="Nothing in this period" className="my-auto" />
      )}
    </ChartCard>
  );
}

const SOFTWARE = [
  { value: 'browser', label: 'Browsers' },
  { value: 'os', label: 'Systems' },
  { value: 'screen', label: 'Screens' },
] as const;

export function SoftwareCard({ traffic }: { traffic: Traffic }) {
  const [by, setBy] = useState<(typeof SOFTWARE)[number]['value']>('browser');
  return <TopCard title="Browsers and screens" icon={<AppWindow />} by={by} traffic={traffic} action={<ViewSwitch label="Split by" value={by} options={SOFTWARE} onChange={setBy} />} />;
}
