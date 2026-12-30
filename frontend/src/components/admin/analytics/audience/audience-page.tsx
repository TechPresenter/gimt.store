'use client';

import { Clock, Languages, Smartphone, Timer, UserCheck, Users } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { HeatGrid } from '@/components/admin/kit/heat-grid';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { percent, plural } from '@/lib/format';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { AnalyticsOverview, AnalyticsSettings } from '@/types/analytics';
import { AnalyticsPage, ReportView } from '../shared/frame';
import { METRICS, show } from '../shared/names';
import { changeOf, useReport, type Traffic } from '../shared/use-traffic';
import { bestTime } from './best-time';
import { DeviceCard, VisitorCard } from './compare-cards';
import { PlacesCard } from './places-card';
import { SoftwareCard, TopCard } from './top-card';

export const AudiencePage = () => (
  <AnalyticsPage title="Audience">
    {(traffic) => <Audience traffic={traffic} />}
  </AnalyticsPage>
);

function Audience({ traffic }: { traffic: Traffic }) {
  const report = useReport<AnalyticsOverview>('overview', traffic.query);
  const { data: settings } = useAdminData<AnalyticsSettings>('/analytics/settings');
  return (
    <ReportView of={report} from={traffic.range.from}>
      {({ totals, before, devices, hours }) => {
        const phone = devices.find((row) => row.key === 'phone');
        const isBlind = totals.returning_rate === null && settings?.recognise_returning === false;
        return (
          <>
            <StatRow tiles>
              <StatCard label="Visitors" value={show('visitors', totals.visitors)} help={METRICS.visitors.text} icon={<Users />} change={changeOf(totals.visitors, before.visitors)} />
              <StatCard label="Returning visitors" value={show('returning_rate', totals.returning_rate)} help={METRICS.returning_rate.text} icon={<UserCheck />} change={changeOf(totals.returning_rate, before.returning_rate)} note={isBlind ? 'Visitors are not recognised' : undefined} />
              <StatCard label="Visits on a phone" value={percent(phone?.share ?? 0, 1)} icon={<Smartphone />} note={plural(phone?.sessions ?? 0, 'visit')} />
              <StatCard label="Average visit" value={show('seconds', totals.seconds)} help={METRICS.seconds.text} icon={<Timer />} change={changeOf(totals.seconds, before.seconds)} />
            </StatRow>
            <PlacesCard traffic={traffic} state={report.meta?.state} />
            <div className="grid gap-4 xl:grid-cols-2">
              <DeviceCard rows={devices} traffic={traffic} />
              <VisitorCard traffic={traffic} isRecognised={settings?.recognise_returning} />
            </div>
            <ChartCard title="When people visit" icon={<Clock />} footer={bestTime(hours, traffic.range)}>
              <HeatGrid label="Visits by weekday and hour" values={hours} unit={['visit', 'visits']} />
            </ChartCard>
            <div className="grid gap-4 xl:grid-cols-2">
              <SoftwareCard traffic={traffic} />
              <TopCard title="Languages" icon={<Languages />} by="language" traffic={traffic} />
            </div>
          </>
        );
      }}
    </ReportView>
  );
}
