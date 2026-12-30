import { CircleCheck, ListChecks, Radar, ScanSearch } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { timeAgo } from '@/lib/admin/dates';
import { dateTime, number, plural } from '@/lib/format';
import type { SeoOverview } from '@/types/seo';
import { hasPages, ProblemCard } from '../audit/problem';
import { LineChart } from '../line-chart';
import { Figures } from './figures';
import { dayLabels } from './traffic';

/** The last site audit: how the score developed, and what was found. */
export function AuditRow({ audit, running, trend, problems, hidden_pages }: Pick<SeoOverview, 'audit' | 'running' | 'trend' | 'problems' | 'hidden_pages'>) {
  if (audit?.score == null) {
    return (
      <ChartCard title="Site audit" icon={<ScanSearch />}>
        <EmptyState
          compact
          icon={<Radar />}
          title={running ? 'The first check is running' : 'The shop was not checked yet'}
          text="The check opens every page like a search engine does and shows what to improve, most important first."
          action={<Button href="/admin/seo/audit">{running ? 'See the progress' : 'Go to the site audit'}</Button>}
        />
      </ChartCard>
    );
  }
  const before = trend.at(-2)?.score;
  const open = audit.high + audit.medium + audit.low;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
      <ChartCard title="Site audit" icon={<ScanSearch />} description={audit.finished_at ? `Last check ${timeAgo(audit.finished_at)}, ${plural(audit.pages_done, 'page')} read` : undefined} viewAll="/admin/seo/audit">
        <Figures
          figures={[
            { label: 'Score', value: audit.score, note: before != null && before !== audit.score ? `${audit.score > before ? '+' : '−'}${Math.abs(audit.score - before)} points` : 'of 100' },
            { label: 'To improve', value: number(open), note: audit.high ? `${number(audit.high)} important` : undefined },
            { label: 'Searchable', value: number(audit.indexable), help: 'Pages that search engines may read and show.' },
            { label: 'Hidden', value: number(hidden_pages), help: 'Pages you keep out of search engines on purpose.' },
          ]}
          className="mb-4.5"
        />
        {trend.length > 1 ? (
          <LineChart label="Score of the last checks" lines={['Score']} range={[0, 100]} data={trend.map(({ at, score }) => ({ label: dayLabels(at).label, title: dateTime(at), values: [score] }))} className="min-h-52!" />
        ) : (
          <p className="my-auto max-w-md text-sm text-ink-600">100 means that nothing is left to improve. The next checks appear here as a line, so that you see whether the shop gets better.</p>
        )}
      </ChartCard>
      <ChartCard title="Found by the site audit" icon={<ListChecks />} viewAll="/admin/seo/audit" flush>
        {problems.length ? (
          <div className="border-t border-line">
            {problems.map((problem) => (
              <ProblemCard key={problem.code} problem={problem}>
                {hasPages(problem) && (
                  <Button size="sm" variant="outline" href={`/admin/seo/audit/pages?problem=${problem.code}`}>
                    Show the pages
                  </Button>
                )}
              </ProblemCard>
            ))}
          </div>
        ) : (
          <EmptyState compact icon={<CircleCheck />} title="Nothing to improve" text="The last check found no problems." className="my-auto" />
        )}
      </ChartCard>
    </div>
  );
}
