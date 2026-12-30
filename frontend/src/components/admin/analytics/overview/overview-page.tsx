'use client';

import { Link2, Lightbulb, MapPin, MonitorSmartphone, Files, Globe, CalendarClock, Split } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { HeatGrid } from '@/components/admin/kit/heat-grid';
import { InsightList } from '@/components/admin/kit/insight-list';
import { PageHeader } from '@/components/admin/kit/page-header';
import { RankList } from '@/components/admin/kit/rank-list';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { EmptyState } from '@/components/ui/empty-state';
import { navItemOf } from '@/lib/admin/nav';
import { useAdmin } from '@/lib/admin/session';
import { number } from '@/lib/format';
import { toQuery } from '@/lib/query';
import type { AnalyticsOverview, AnalyticsState, Dimension, TrafficRow } from '@/types/analytics';
import { useLive } from '../live/use-live';
import { ReportView } from '../shared/frame';
import { LocationCredit } from '../shared/location-credit';
import { MetricChart, type Fact } from '../shared/metric-chart';
import { METRICS, show } from '../shared/names';
import { Toolbar } from '../shared/toolbar';
import { rankRows } from '../shared/traffic-table';
import { changeOf, useReport, useTraffic, type Traffic } from '../shared/use-traffic';
import { DownloadMenu } from './download-menu';
import { LiveCard, LivePill } from './live-card';

export function OverviewPage() {
  const traffic = useTraffic();
  const overview = useReport<AnalyticsOverview>('overview', traffic.query);
  const live = useLive(30);
  return (
    <>
      <PageHeader
        title="Website analytics"
        actions={
          <>
            {live.data && <LivePill active={live.data.active} />}
            <DownloadMenu traffic={traffic} />
          </>
        }
      />
      <Toolbar traffic={traffic} />
      <ReportView of={overview} from={traffic.range.from}>{(data) => <Overview data={data} state={overview.meta?.state} traffic={traffic} live={<LiveCard live={live} />} />}</ReportView>
    </>
  );
}

const FACTS = ['seconds', 'bounce_rate', 'views_per_session', 'conversion_rate'] as const;

function Overview({ data, state, traffic, live }: { data: AnalyticsOverview; state?: AnalyticsState; traffic: Traffic; live: ReactNode }) {
  const { can } = useAdmin();
  const mayOpen = (href: string | null) => {
    const item = href && navItemOf(href);
    return !!item && can(item.resource, item.level);
  };
  const { totals, before } = data;
  const facts = FACTS.map((metric): Fact => ({ label: METRICS[metric].label, value: show(metric, totals[metric]), change: changeOf(totals[metric], before[metric]), inverse: METRICS[metric].inverse, help: METRICS[metric].text }));
  const pages = { traffic, viewAll: `/admin/analytics/pages${toQuery(traffic.query)}` };
  const sources = { traffic, viewAll: `/admin/analytics/sources${toQuery(traffic.query)}` };
  const audience = { traffic, viewAll: `/admin/analytics/audience${toQuery(traffic.query)}` };
  return (
    <>
      <MetricChart traffic={traffic} metrics={['visitors', 'sessions', 'views', 'orders', 'revenue']} totals={totals} before={before} series={data.series} facts={facts} />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <ChartCard title="What stands out" icon={<Lightbulb />} flush>
          {data.insights.length ? (
            <InsightList label="What stands out" items={data.insights.map((insight) => ({ ...insight, href: mayOpen(insight.href) ? insight.href : null }))} />
          ) : (
            <EmptyState compact icon={<Lightbulb />} title="Nothing unusual" text="When visits, orders or a source change clearly, it is said here in one sentence." className="my-auto" />
          )}
        </ChartCard>
        {live}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <RankCard title="Channels" icon={<Split />} views={[{ by: 'channel', label: 'Channels', rows: data.channels }]} {...sources} />
        <RankCard title="Top sources" icon={<Link2 />} views={[{ by: 'source', label: 'Sources', rows: data.sources }]} {...sources} />
        <RankCard title="Top pages" icon={<Files />} views={[{ by: 'page', label: 'Pages', rows: data.pages }]} {...pages} />
        <RankCard
          title="Places"
          icon={<MapPin />}
          views={[
            { by: 'country', label: 'Countries', rows: data.countries },
            {
              by: 'region',
              label: 'States',
              rows: data.regions,
              empty: state && !state.has_location_file && (
                <EmptyState
                  compact
                  icon={<Globe />}
                  title="States are not known yet"
                  text={
                    <>
                      The shop needs a free file that knows them. It is installed with one click under{' '}
                      <Link href="/admin/analytics/settings" className="font-semibold text-brand-700 hover:underline">
                        Counting
                      </Link>
                      .
                    </>
                  }
                  className="my-auto"
                />
              ),
            },
          ]}
          {...audience}
          footer={state?.credit && <LocationCredit credit={state.credit} />}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
        <ChartCard title="Devices and browsers" icon={<MonitorSmartphone />} viewAll={audience.viewAll}>
          {data.devices.length ? (
            <div className="grid gap-3">
              <RankList label="Devices" rows={rankRows(data.devices, 'device', traffic)} format={number} />
              <RankList label="Browsers" rows={rankRows(data.browsers.slice(0, 5), 'browser', traffic)} format={number} color="var(--chart-2)" className="border-t border-line pt-3" />
            </div>
          ) : (
            <NoVisits icon={<MonitorSmartphone />} />
          )}
        </ChartCard>
        <ChartCard title="When people visit" icon={<CalendarClock />} viewAll={audience.viewAll}>
          {totals.sessions ? <HeatGrid label="Visits by weekday and hour" values={data.hours} unit={['visit', 'visits']} className="my-auto" /> : <NoVisits icon={<CalendarClock />} />}
        </ChartCard>
      </div>
    </>
  );
}

const NoVisits = ({ icon }: { icon: ReactNode }) => <EmptyState compact icon={icon} title="No visits in this period" text="Choose a longer period, or remove a filter." className="my-auto" />;

interface RankCardProps {
  title: string;
  icon: ReactNode;
  traffic: Traffic;
  viewAll: string;
  /** More than one get a switch. */
  views: [RankView, ...RankView[]];
  footer?: ReactNode;
}
interface RankView {
  by: Dimension;
  label: string;
  rows: TrafficRow[];
  /** Instead of the usual text when there are no rows. */
  empty?: ReactNode;
}

function RankCard({ title, icon, traffic, viewAll, views, footer }: RankCardProps) {
  const [by, setBy] = useState(views[0].by);
  const view = views.find((one) => one.by === by) ?? views[0];
  return (
    <ChartCard
      title={title}
      icon={icon}
      viewAll={viewAll}
      footer={footer}
      action={views.length > 1 && <ViewSwitch label={`${title}: what is listed`} value={by} onChange={setBy} options={views.map((one) => ({ value: one.by, label: one.label }))} className="ml-auto" />}
    >
      {view.rows.length ? (
        <RankList label={view.label} rows={rankRows(view.rows, view.by, traffic)} format={number} />
      ) : (
        view.empty || <NoVisits icon={icon} />
      )}
    </ChartCard>
  );
}
