'use client';

import { Angry, Clock, Files, Hourglass, MousePointer2, MousePointerClick, MoveVertical, ScanEye, Search } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { RankList } from '@/components/admin/kit/rank-list';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { today } from '@/lib/admin/dates';
import { number, percent } from '@/lib/format';
import type { AnalyticsBehaviour, ClickRow } from '@/types/analytics';
import { AnalyticsPage, ReportView } from '../shared/frame';
import { METRICS, show } from '../shared/names';
import { pageHref } from '../shared/traffic-table';
import { changeOf, useReport, type Traffic } from '../shared/use-traffic';
import { ScrollDepth } from './scroll-depth';
import { Trouble } from './trouble';
import { Ways } from './ways';

export const BehaviourPage = () => (
  <AnalyticsPage title="Behaviour">
    {(traffic) => <Behaviour traffic={traffic} />}
  </AnalyticsPage>
);

function Behaviour({ traffic }: { traffic: Traffic }) {
  const report = useReport<AnalyticsBehaviour>('behaviour', traffic.query);
  // Clicks are only known for whole days, so those of today have nothing to be compared with.
  const clicksChange = traffic.range.from === today() ? () => null : changeOf;
  return (
    <ReportView of={report} from={traffic.range.from}>
      {({ totals, before, trouble, clicks, clicks_of_everyone, scroll, paths, durations, depths }) => (
        <>
          <StatRow columns={3}>
            <StatCard label="Clicks" value={number(totals.clicks)} help="Clicks and taps on buttons, links and pictures of the shop." icon={<MousePointerClick />} change={clicksChange(totals.clicks, before.clicks)} />
            <StatCard label="Rage clicks" value={number(totals.rage)} help="Three or more fast clicks on the same spot. Something is slow there, or does not do what people expect." icon={<Angry />} change={clicksChange(totals.rage, before.rage)} inverse />
            <StatCard label="Dead clicks" value={number(totals.dead)} help="Clicks on something that does not react, such as a picture that looks like a button." icon={<MousePointer2 />} change={clicksChange(totals.dead, before.dead)} inverse />
            <StatCard label="Scroll depth" value={totals.scroll === null ? '–' : percent(totals.scroll)} help="How much of a page people see on average. 100% means down to the last line." icon={<MoveVertical />} change={changeOf(totals.scroll, before.scroll)} />
            <StatCard label="Average visit" value={show('seconds', totals.seconds)} help={METRICS.seconds.text} icon={<Clock />} change={changeOf(totals.seconds, before.seconds)} />
            <StatCard label="Searches" value={number(totals.searches)} help="How often somebody used the search of the shop." icon={<Search />} change={changeOf(totals.searches, before.searches)} />
          </StatRow>
          {clicks_of_everyone && <Alert>Clicks are only added up for each page, without the visit they belong to. So the clicks here follow the filters for the page and the device, but not the others.</Alert>}
          <Trouble rows={trouble} traffic={traffic} />
          <div className="grid gap-4 xl:grid-cols-2">
            <Clicks rows={clicks} traffic={traffic} />
            <ScrollDepth rows={scroll} />
          </div>
          <Ways paths={paths} />
          <div className="grid gap-4 xl:grid-cols-2">
            <Spread title="Length of the visits" icon={<Hourglass />} rows={durations} />
            <Spread title="Pages per visit" icon={<Files />} rows={depths} />
          </div>
          <p className="flex items-center justify-center gap-2 text-center text-[13px] text-ink-600">
            <ScanEye size={16} aria-hidden className="shrink-0 text-ink-500" />
            <span>
              Recordings of visits and heatmaps come with Microsoft Clarity, free of charge.{' '}
              <Link href="/admin/analytics/clarity" className="font-semibold text-brand-700 hover:underline">
                Go to Clarity
              </Link>
            </span>
          </p>
        </>
      )}
    </ReportView>
  );
}

const Nothing = (props: { icon: ReactNode; title: string; text?: string }) => <EmptyState compact {...props} className="my-auto" />;

const FIRST_CLICKS = 10;

function Clicks({ rows, traffic }: { rows: ClickRow[]; traffic: Traffic }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FIRST_CLICKS);
  return (
    <ChartCard title="Clicked most" icon={<MousePointerClick />}>
      {rows.length ? (
        <RankList label="Clicks by button or link" format={number} rows={shown.map((row) => ({ key: `${row.path} ${row.target}`, name: row.target, detail: row.title || row.path, value: row.clicks, href: pageHref(row.path, traffic) }))} />
      ) : (
        <Nothing icon={<MousePointerClick />} title="No clicks in this period" text="What visitors click appears here, with the page it is on." />
      )}
      {rows.length > FIRST_CLICKS && (
        <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)} className="mt-2 self-center">
          {all ? 'Show fewer' : `Show all ${number(rows.length)}`}
        </Button>
      )}
    </ChartCard>
  );
}

/** Visits by length or number of pages, from short to long. */
const Spread = ({ title, icon, rows }: { title: string; icon: ReactNode; rows: AnalyticsBehaviour['durations'] }) => (
  <ChartCard title={title} icon={icon}>
    {rows.some((row) => row.sessions > 0) ? (
      <RankList label={title} rows={rows.map((row) => ({ name: row.label, value: row.sessions, note: percent(row.share, row.share < 10 ? 1 : 0) }))} format={number} />
    ) : (
      <Nothing icon={icon} title="No visits in this period" />
    )}
  </ChartCard>
);
