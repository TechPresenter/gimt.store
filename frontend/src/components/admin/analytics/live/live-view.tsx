'use client';

import { Clock, Files, IndianRupee, MapPin, ShoppingCart, Split, UsersRound, UserRoundX, Eye } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { LiveDot } from '@/components/admin/kit/live-dot';
import { RankList, type RankRow } from '@/components/admin/kit/rank-list';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { inr, number, plural } from '@/lib/format';
import { toQuery } from '@/lib/query';
import type { Credit, DeviceKind, LiveTraffic } from '@/types/analytics';
import { LocationCredit } from '../shared/location-credit';
import { CHANNELS, DEVICES, RowIcon } from '../shared/names';
import { changeOf } from '../shared/use-traffic';
import { EventStream } from './event-stream';
import { MinuteBars } from './minute-bars';
import { VisitList } from './visit-list';

export function LiveView({ data, credit }: { data: LiveTraffic; credit?: Credit | null }) {
  const { active, today, yesterday } = data;
  return (
    <>
      <Spoken text={active === 1 ? '1 person is on the website now' : `${number(active)} people are on the website now`} />
      <Card flush className="overflow-hidden rounded-panel!">
        <div className="grid lg:grid-cols-[19rem_minmax(0,1fr)]">
          <PeopleNow active={active} devices={data.devices} />
          <section aria-label="Pages opened per minute" className="flex min-w-0 flex-col border-line p-4.5 max-lg:border-t lg:border-l">
            <h2 className="mb-3 font-body text-[16.5px] leading-tight font-bold tracking-[-0.01em] text-ink-950">Pages opened per minute</h2>
            <MinuteBars minutes={data.minutes} className="min-h-52!" />
          </section>
        </div>
      </Card>

      <StatRow>
        <StatCard label="Visitors today" icon={<UsersRound />} {...against(today.visitors, yesterday.visitors, number)} />
        <StatCard label="Page views today" icon={<Eye />} {...against(today.views, yesterday.views, number)} />
        <StatCard label="Orders today" icon={<ShoppingCart />} {...against(today.orders, yesterday.orders, number)} />
        <StatCard label="Revenue today" icon={<IndianRupee />} {...against(today.revenue, yesterday.revenue, (sum) => inr(Math.round(sum)))} />
      </StatRow>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-4 sm:grid-cols-2 xl:content-stretch">
          <NowList
            title="Pages being read"
            icon={<Files />}
            rows={data.pages.map((page) => ({ key: page.path, name: page.title || page.path, detail: page.title ? page.path : null, value: page.people, href: `/admin/analytics/pages/detail${toQuery({ page_path: page.path })}` }))}
            empty="The pages that are open at this moment."
            className="sm:col-span-2"
          />
          <NowList
            title="Where they came from"
            icon={<Split />}
            rows={data.sources.map(({ label, channel, people }) => ({ key: `${channel} ${label}`, name: label || CHANNELS[channel].label, value: people, icon: <RowIcon by="channel" value={channel} /> }))}
            empty="Google, WhatsApp and other ways into the shop."
          />
          <NowList
            title="Places"
            icon={<MapPin />}
            rows={data.places.map(({ label, country, people }) => ({ key: `${country} ${label}`, name: label || 'Not known', value: people, icon: <RowIcon by="country" value={country} /> }))}
            empty="Cities and countries of the people who are here."
            footer={credit && <LocationCredit credit={credit} />}
          />
        </div>
        <EventStream events={data.events} now={data.at} />
      </div>

      <ChartCard title="Visits going on" icon={<Clock />} flush>
        <VisitList visits={data.visits} />
      </ChartCard>
    </>
  );
}

const against = (now: number, before: number, show: (value: number) => string) => ({ value: show(now), change: changeOf(now, before), note: `${show(before)} yesterday until this time` });

function PeopleNow({ active, devices }: { active: number; devices: Record<DeviceKind, number> }) {
  return (
    <section aria-label="On the website now" className="flex flex-col justify-between gap-5 p-5">
      <h2 className="flex items-center gap-2.5 font-body text-[16.5px] leading-tight font-bold tracking-[-0.01em] text-ink-950">
        <LiveDot /> On the website now
      </h2>
      <p>
        <span className="block text-[68px] leading-none font-bold tracking-tighter text-ink-950 tabular-nums">{number(active)}</span>
        <span className="mt-2 block text-sm text-ink-600">{active === 1 ? 'person' : 'people'} in the last five minutes</span>
      </p>
      <ul className="grid grid-cols-3 gap-2">
        {(Object.keys(DEVICES) as DeviceKind[]).map((device) => {
          const { label, Icon } = DEVICES[device];
          return (
            <li key={device} className="rounded-xl bg-soft px-3 py-2.5">
              <span className="flex items-center gap-1.5 text-lg leading-tight font-bold text-ink-950 tabular-nums">
                <Icon size={16} aria-hidden className="text-ink-500" /> {number(devices[device])}
              </span>
              <span className="mt-0.5 block text-[12.5px] leading-tight text-ink-600">{label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function NowList({ title, icon, rows, empty, footer, className }: { title: string; icon: ReactNode; rows: RankRow[]; empty: string; footer?: ReactNode; className?: string }) {
  return (
    <ChartCard title={title} icon={icon} footer={footer} className={className}>
      {rows.length ? <RankList label={title} rows={rows} format={(people) => plural(people, 'person', 'people')} /> : <EmptyState compact icon={<UserRoundX />} title="Nobody at this moment" text={empty} className="my-auto py-5!" />}
    </ChartCard>
  );
}

/** Reads the number out when it changed, but not more often than once a minute. */
function Spoken({ text }: { text: string }) {
  const latest = useRef(text);
  const [said, setSaid] = useState('');
  useEffect(() => {
    latest.current = text;
  }, [text]);
  useEffect(() => {
    const timer = setInterval(() => setSaid(latest.current), 60_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <p role="status" className="sr-only">
      {said}
    </p>
  );
}
