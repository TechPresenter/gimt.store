'use client';

import { ArrowRight, CircleCheck, ListChecks, Search, SearchCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { timeAgo } from '@/lib/admin/dates';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { number } from '@/lib/format';
import type { SeoOverview } from '@/types/seo';
import { ChartCard } from '../kit/chart-card';
import { ErrorState } from '../kit/states';
import { taskTitle } from '../seo/overview/tasks-card';
import { ScoreRing } from '../seo/shared';

const PARTS = [
  { key: 'technology', label: 'Technology' },
  { key: 'content', label: 'Content' },
  { key: 'speed', label: 'Speed' },
  { key: 'visibility', label: 'Visibility' },
] as const;

/** How the shop stands in search engines, and the one thing that helps most now. */
export function SeoCard() {
  const { data, error, reload } = useAdminData<SeoOverview>('/seo/overview');
  const audit = data?.audit;
  return (
    <ChartCard title="SEO health" icon={<SearchCheck />} description={audit?.finished_at ? `Checked ${timeAgo(audit.finished_at)}` : undefined} viewAll="/admin/seo">
      {error ? (
        <ErrorState compact message={error.message} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : data.scores.all === null ? (
        <EmptyState compact icon={<SearchCheck />} title="Not checked yet" text="The check reads every page like Google does and says what to improve." className="py-6!" action={<Button size="sm" href="/admin/seo/audit">Go to the site audit</Button>} />
      ) : (
        <div className="flex flex-1 flex-col gap-4">
          <div className="flex flex-1 items-center gap-5">
            <ScoreRing score={data.scores.all} size={112} />
            <dl className="grid min-w-0 flex-1 gap-1.5 text-[13.5px]">
              {PARTS.map(({ key, label }) => (
                <div key={key} className="flex items-baseline justify-between gap-2">
                  <dt className="truncate text-ink-600">{label}</dt>
                  <dd className="font-semibold text-ink-950 tabular-nums">{data.scores[key] ?? <span className="font-normal text-ink-500">no data</span>}</dd>
                </div>
              ))}
            </dl>
          </div>
          <NextStep task={data.tasks[0]} />
          {audit && (
            <ul className="-mb-1.5 divide-y divide-line">
              <Fact icon={<Search />} label="Pages Google may show" value={audit.indexable} />
              <Fact icon={<ListChecks />} label="Things to improve" value={audit.high + audit.medium + audit.low} />
            </ul>
          )}
        </div>
      )}
    </ChartCard>
  );
}

const NextStep = ({ task }: { task?: SeoOverview['tasks'][number] }) =>
  task ? (
    <Link href={task.href} className="group/next flex items-center gap-3 rounded-xl bg-brand-50 px-3.5 py-2.5 transition-colors hover:bg-brand-100">
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-brand-700">Do this next</span>
        <span className="line-clamp-2 text-[13.5px] leading-snug font-semibold text-ink-950">{taskTitle(task)}</span>
      </span>
      <ArrowRight size={16} aria-hidden className="shrink-0 text-brand-700 transition-transform group-hover/next:translate-x-0.5" />
    </Link>
  ) : (
    <p className="flex items-center gap-2 rounded-xl bg-mint-soft px-3.5 py-2.5 text-[13.5px] font-semibold text-mint-ink">
      <CircleCheck size={17} aria-hidden /> Nothing to do at the moment
    </p>
  );

const Fact = ({ icon, label, value }: { icon: ReactNode; label: string; value: number }) => (
  <li>
    <Link href="/admin/seo/audit" className="flex min-h-10 items-center gap-2.5 text-[13.5px] text-ink-900 transition-colors hover:text-brand-700 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-ink-500">
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <b className="font-semibold tabular-nums">{number(value)}</b>
    </Link>
  </li>
);
