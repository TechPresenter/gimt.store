'use client';

import { CornerDownRight, Eye, FileQuestionMark, FileSearch, LogIn, LogOut, Split } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { PageHeader } from '@/components/admin/kit/page-header';
import { RankList, type RankRow } from '@/components/admin/kit/rank-list';
import { readable } from '@/components/admin/seo/shared';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { presetOf, presetRange } from '@/lib/admin/dates';
import { duration, number, percent } from '@/lib/format';
import { toQuery } from '@/lib/query';
import type { PageTraffic } from '@/types/analytics';
import { ReportView } from '../shared/frame';
import { MetricChart, type Fact } from '../shared/metric-chart';
import { KINDS } from '../shared/names';
import { Toolbar } from '../shared/toolbar';
import { OpenInShop, pageHref, rankRows } from '../shared/traffic-table';
import { changeOf, useReport, useTraffic, type Traffic } from '../shared/use-traffic';
import { ClickCard } from './click-card';
import { ScrollCard } from './scroll-card';
import { VitalsCard } from './vitals-card';

const PAGES = '/admin/analytics/pages';

/** One page of the shop: ?page_path=/offers. "path" and "page" in the address are a filter and the page of a list. */
export function PageDetail() {
  const path = useSearchParams().get('page_path') ?? '';
  const traffic = useTraffic();
  const report = useReport<PageTraffic>(path && 'page', { ...traffic.query, path });
  // The server knows only pages that were opened at least once.
  const isNever = report.error?.status === 404;
  // While another page is loading the data is still the one of the page before.
  const data = report.data?.path === path ? report.data : null;

  if (!path) {
    return (
      <>
        <PageHeader title="One page" crumbs={[{ label: 'Pages', href: PAGES }]} />
        <Card>
          <EmptyState icon={<FileSearch />} title="No page was chosen" text="Choose one from the list to see its readers, its clicks and its speed." action={<Button href={PAGES}>Go to the list</Button>} />
        </Card>
      </>
    );
  }
  return (
    <>
      <PageHeader
        title={data?.title || readable(path)}
        crumbs={[{ label: 'Pages', href: PAGES + toQuery(traffic.query) }]}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="break-all">{data?.title ? readable(path) : 'A page of the shop'}</span>
            {data && <span className="rounded-lg bg-tile-7 px-2 py-0.5 text-[13px] font-medium text-ink-600">{KINDS[data.kind].label}</span>}
          </span>
        }
        actions={<OpenInShop path={path} />}
      />
      <Toolbar traffic={traffic} hide={['path']} />
      {isNever ? (
        <NoReaders path={path} traffic={traffic} isNever />
      ) : (
        <ReportView of={{ ...report, data }} from={traffic.range.from}>
          {(page) => (page.totals.views || page.before.views ? <PageNumbers key={path} data={page} traffic={traffic} /> : <NoReaders path={path} traffic={traffic} />)}
        </ReportView>
      )}
    </>
  );
}

function PageNumbers({ data, traffic }: { data: PageTraffic; traffic: Traffic }) {
  const { totals, before } = data;
  const facts: Fact[] = [
    { label: 'Time on the page', value: totals.seconds === null ? '–' : duration(totals.seconds), change: changeOf(totals.seconds, before.seconds), help: 'Average time in which the page was really in view and in use.' },
    { label: 'Bounce rate', value: rate(totals.bounce_rate), change: changeOf(totals.bounce_rate, before.bounce_rate), inverse: true, help: 'Visits that began here and ended without another page or action, out of a hundred that began here.' },
    { label: 'Visits began here', value: number(totals.entries), change: changeOf(totals.entries, before.entries), help: 'For these visits it was the first page of the shop.' },
    { label: 'Left the shop from here', value: rate(totals.exit_rate), change: changeOf(totals.exit_rate, before.exit_rate), inverse: true, help: `How often this was the last page of a visit, out of a hundred views. In this period: ${number(totals.exits)}.` },
  ];
  return (
    <>
      <MetricChart traffic={traffic} metrics={['views', 'visitors']} totals={totals} before={before} series={data.series} facts={facts} />
      <WayCard data={data} traffic={traffic} />
      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Where its readers come from" icon={<Split />}>
          {data.sources.length ? <RankList label="Sources" rows={rankRows(data.sources, 'source', traffic)} format={number} /> : <Nothing />}
        </ChartCard>
        <ScrollCard reached={data.scroll} average={totals.scroll} />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <ClickCard clicks={data.clicks} isOfEveryone={data.clicks_of_everyone} />
        <VitalsCard vitals={data.vitals} />
      </div>
    </>
  );
}

const rate = (value: number | null) => (value === null ? '–' : percent(value, 1));
const Nothing = () => <EmptyState compact icon={<Eye />} title="Nothing in this period" text="Choose a longer period, or remove a filter." className="my-auto" />;

/** The page in the middle, what was opened before it on the left and after it on the right. */
function WayCard({ data, traffic }: { data: PageTraffic; traffic: Traffic }) {
  const rows = (steps: PageTraffic['came_from'], outside: string, icon: RankRow['icon']): RankRow[] =>
    steps.map(({ path, title, count, share }) => ({
      key: path || 'outside',
      name: path ? title || readable(path) : outside,
      detail: path && title ? readable(path) : null,
      value: count,
      note: percent(share, share < 10 ? 1 : 0),
      ...(path ? { href: pageHref(path, traffic) } : { icon }),
    }));
  const before = rows(data.came_from, 'Came from outside', <LogIn aria-hidden />);
  const after = rows(data.went_to, 'Left the shop', <LogOut aria-hidden />);
  return (
    <ChartCard title="The way through this page" icon={<CornerDownRight />} help="What was opened right before and right after it">
      <div className="grid items-center gap-x-6 gap-y-4 lg:grid-cols-[minmax(0,1fr)_11rem_minmax(0,1fr)]">
        <section aria-label="Opened before" className="self-start">
          <h3 className="mb-2 px-2.5 text-[13px] font-semibold text-ink-600">Before</h3>
          {before.length ? <RankList label="Opened before" rows={before} format={number} /> : <Nothing />}
        </section>
        <p className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3.5 text-center text-[13px] leading-snug text-brand-800">
          <b className="block text-2xl leading-tight font-bold tracking-tight text-ink-950 tabular-nums">{number(data.totals.views)}</b>
          {data.totals.views === 1 ? 'view' : 'views'} of this page
        </p>
        <section aria-label="Opened after" className="self-start">
          <h3 className="mb-2 px-2.5 text-[13px] font-semibold text-ink-600">After</h3>
          {after.length ? <RankList label="Opened after" rows={after} format={number} color="var(--chart-2)" /> : <Nothing />}
        </section>
      </div>
    </ChartCard>
  );
}

function NoReaders({ path, traffic, isNever = false }: { path: string; traffic: Traffic; /** Not in any period, so another one would not help. */ isNever?: boolean }) {
  const isFiltered = !isNever && Object.keys(traffic.filters).some((name) => name !== 'path');
  return (
    <Card>
      <EmptyState
        icon={<FileQuestionMark />}
        title={isNever ? 'Nobody has opened this page yet' : 'Nobody opened this page in this period'}
        text={isFiltered ? 'Perhaps the filters leave nothing over, or the page is new. It is counted from its first visit on.' : 'Perhaps the page is new, or nobody finds it yet. It is counted from its first visit on.'}
        action={
          <>
            {!isNever && presetOf(traffic.range)?.key !== 'year' && (
              <Button variant="outline" onClick={() => traffic.setRange(presetRange('year'))}>
                Look at the last 12 months
              </Button>
            )}
            {isFiltered && (
              <Button variant="outline" onClick={traffic.clearFilters}>
                Remove the filters
              </Button>
            )}
            <Button variant="outline" href={path} target="_blank">
              Open the page
            </Button>
          </>
        }
      />
    </Card>
  );
}
