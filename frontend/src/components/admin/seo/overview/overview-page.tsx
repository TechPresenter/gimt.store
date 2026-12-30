'use client';

import { Radar } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { Button } from '@/components/ui/button';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import type { SeoOverview } from '@/types/seo';
import { LocalNote, useCanEditSeo } from '../shared';
import { AuditRow } from './audit-row';
import { ConnectCard, missingOf } from './connect-card';
import { Backlinks, Broken, Vitals } from './details';
import { Indexing, Rankings } from './places';
import { ProductData } from './product-data';
import { ScoreCard } from './score-card';
import { TasksCard } from './tasks-card';
import { ToolsCard } from './tools-card';
import { Google, Organic } from './traffic';

const PERIODS = [
  { value: '7', label: '7 days' },
  { value: '28', label: '28 days' },
  { value: '90', label: '90 days' },
] as const;
type Days = (typeof PERIODS)[number]['value'];

export function OverviewPage() {
  const wanted = useSearchParams().get('days');
  const days = PERIODS.find(({ value }) => value === wanted)?.value ?? '28';
  const overview = useAdminData<SeoOverview>('/seo/overview', { days });
  const canEdit = useCanEditSeo();
  return (
    <>
      <PageHeader
        title="SEO overview"
        actions={
          <Button icon={<Radar size={17} />} href="/admin/seo/audit">
            {canEdit ? 'Check the shop' : 'Site audit'}
          </Button>
        }
      />
      <Loaded of={overview}>{(data) => <Overview data={data} days={days} isLoading={overview.loading} />}</Loaded>
      <ProductData />
    </>
  );
}

const ROW = 'grid grid-cols-[minmax(0,1fr)] gap-4';
const PAIR = `${ROW} xl:grid-cols-2`;

function Overview({ data, days, isLoading }: { data: SeoOverview; days: Days; isLoading: boolean }) {
  const [showsAll, setShowsAll] = useState(false);
  const missing = missingOf(data);
  const isConnected = data.search_console.is_connected;
  const showsGoogle = isConnected || !!data.google;
  const showsPlaces = isConnected || !!data.rankings || !!data.indexing;
  const showsVitals = !!data.vitals || data.pagespeed.has_key;
  // The card with the connections says the same with more room.
  const tasks = data.tasks.filter(({ code }) => code !== 'connect_search' || !missing.length);
  const connect = missing.length > 0 && <ConnectCard missing={missing} />;
  return (
    <div className={ROW}>
      {!data.is_public && <LocalNote url={data.shop_url}>Everything here can be prepared now. Google, Bing and the speed tests join in when the shop runs on its own domain.</LocalNote>}

      <div className={cn(ROW, 'xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]', showsAll && 'items-start')}>
        <ScoreCard scores={data.scores} />
        <TasksCard tasks={tasks} showsAll={showsAll} onShowAll={setShowsAll} />
      </div>

      <section aria-labelledby="seo-visits" className="mt-2">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
          <div>
            <h2 id="seo-visits" className="font-body text-[17px] leading-tight font-bold tracking-[-0.01em] text-ink-950">
              Visits and clicks
            </h2>
            <p className="mt-0.5 text-[13px] text-ink-500">Changes compare with the same number of days before</p>
          </div>
          <ViewSwitch label="Period" value={days} options={PERIODS} onChange={(next) => history.replaceState(null, '', location.pathname + (next === '28' ? '' : `?days=${next}`))} />
        </div>
        <div className={cn(PAIR, 'transition-opacity', isLoading && 'opacity-60')}>
          <Organic organic={data.organic} />
          {showsGoogle ? <Google google={data.google} /> : connect}
        </div>
      </section>

      {showsPlaces && (
        <div className={PAIR}>
          <Rankings rankings={data.rankings} />
          <Indexing indexing={data.indexing} />
        </div>
      )}

      <div className={cn(ROW, 'lg:grid-cols-2', showsVitals && 'xl:grid-cols-3')}>
        {showsVitals && <Vitals vitals={data.vitals} />}
        <Backlinks backlinks={data.backlinks} />
        <Broken broken={data.broken} misses={data.misses} />
      </div>
      {showsGoogle && connect}

      <AuditRow {...data} />
      <ToolsCard data={data} />
    </div>
  );
}
