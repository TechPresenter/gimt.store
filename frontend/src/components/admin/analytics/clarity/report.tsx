'use client';

import { CalendarX, ChartSpline, Lightbulb, MonitorSmartphone, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { Delta } from '@/components/admin/kit/delta';
import { InsightList } from '@/components/admin/kit/insight-list';
import { MetricBar, type Metric } from '@/components/admin/kit/metric-bar';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { rangeText } from '@/lib/admin/dates';
import { number, percent, plural } from '@/lib/format';
import type { ClarityBlock, ClarityDimension, ClarityLinks, ClarityReport, ClarityRow, ClarityTotals, ClarityTrouble } from '@/types/clarity';
import { recordingsOf, share, SPLITS, time, TROUBLE, troubleShare, TROUBLES } from './names';
import { LatestCard } from './waiting';

type Daily = 'sessions' | 'visitors_per_day' | 'pages_per_session' | 'scroll' | 'active_seconds';
const DAILY: Record<Daily, { label: string; format: (value: number) => string; whole: boolean }> = {
  sessions: { label: 'Visits', format: number, whole: true },
  visitors_per_day: { label: 'People per day', format: number, whole: true },
  pages_per_session: { label: 'Pages per visit', format: (value) => value.toFixed(1), whole: false },
  scroll: { label: 'Scroll depth', format: (value) => percent(value, 0), whole: true },
  active_seconds: { label: 'Active time', format: time, whole: true },
};
const TONES = { high: 'bad', medium: 'warn', info: 'info', good: 'good' } as const;

export function Report({ data }: { data: ClarityReport }) {
  const { totals, change, links, insights, latest, range, known_days, blocks } = data;
  if (!totals) {
    return (
      <>
        {latest && <LatestCard latest={latest} />}
        <Card>
          <EmptyState icon={<CalendarX />} title="No numbers for these days" text="Clarity only gives out its last three days, so days before the connection cannot be filled in later. Choose another period." />
        </Card>
      </>
    );
  }
  const days = data.days.length;
  return (
    <>
      <Numbers data={data} totals={totals} />
      {known_days.now < days && (
        <p className="-mt-1.5 text-[13px] text-ink-600">
          Numbers are known for {known_days.now} of {plural(days, 'day')}. {blocks.length > 0 && <Blocks blocks={blocks} />}
        </p>
      )}
      <ChartCard title="What annoys visitors" icon={<TriangleAlert />} description={`Share of the visits in which it happened, ${rangeText(range)}`} flush>
        <ul className="grid gap-px overflow-hidden rounded-b-panel border-t border-line bg-line sm:grid-cols-2 xl:grid-cols-3">
          {TROUBLES.map((key) => (
            <Trouble key={key} kind={key} numbers={totals.trouble[key]} change={change?.trouble[key] ?? null} links={links} />
          ))}
        </ul>
      </ChartCard>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <ChartCard title="Trouble day by day" icon={<ChartSpline />} description="Percent of the visits">
          <TrendChart
            label={`Trouble day by day, ${rangeText(range)}`}
            series={(['rage', 'dead', 'quick_back'] as const).map((key) => ({ key, label: TROUBLE[key].label }))}
            data={data.days.map((day) => ({ label: day.label, title: day.title, values: Object.fromEntries((['rage', 'dead', 'quick_back'] as const).map((key) => [key, day.numbers?.trouble[key].share ?? null])) }))}
            format={(value) => percent(value, 1)}
            axisFormat={(value) => percent(value, 0)}
            whole={false}
          />
        </ChartCard>
        <ChartCard title="What stands out" icon={<Lightbulb />} flush>
          {insights.length ? (
            <InsightList label="What stands out" items={insights.map(({ severity, title, text, url }) => ({ tone: TONES[severity], title, text, href: url, action: 'Watch' }))} />
          ) : (
            <EmptyState compact icon={<Lightbulb />} title="Too early to say" text="Sentences appear here from 100 visits on. Fewer would say more about chance than about the shop." className="my-auto" />
          )}
        </ChartCard>
      </div>
      {latest && <LatestCard latest={latest} />}
      <Splits splits={data.splits} days={known_days.now} />
    </>
  );
}

function Numbers({ data: { days, change, range }, totals }: { data: ClarityReport; totals: ClarityTotals }) {
  const [metric, setMetric] = useState<Daily>('sessions');
  const { label, format, whole } = DAILY[metric];
  const metrics = (Object.keys(DAILY) as Daily[]).map((key): Metric<Daily> => ({ key, label: DAILY[key].label, value: totals[key] === null ? '–' : DAILY[key].format(totals[key]), change: change?.[key] ?? null }));
  return (
    <Card flush className="overflow-hidden rounded-panel!">
      <MetricBar label="Number shown in the chart" metrics={metrics} value={metric} onChange={setMetric} />
      <div className="flex min-w-0 flex-col p-4.5">
        <TrendChart
          label={`${label}, ${rangeText(range)}`}
          series={[{ key: metric, label }]}
          data={days.map((day) => ({ label: day.label, title: day.title, values: { [metric]: day.numbers?.[metric] ?? null } }))}
          format={format}
          whole={whole}
          className="min-h-72!"
        />
      </div>
    </Card>
  );
}

/** Days that Clarity only told together. */
const Blocks = ({ blocks }: { blocks: ClarityBlock[] }) => (
  <>
    Known only as a sum:{' '}
    {blocks.map((block, i) => (
      <span key={block.from}>
        {i > 0 && ', '}
        {rangeText(block)} ({plural(block.numbers.sessions, 'visit')})
      </span>
    ))}
    .
  </>
);

function Trouble({ kind, numbers, change, links }: { kind: ClarityTrouble; numbers: { count: number | null; share: number | null }; change: number | null; links: ClarityLinks | null }) {
  const { label, text, Icon } = TROUBLE[kind];
  const recordings = recordingsOf(links, kind);
  return (
    <li className="flex min-w-0 gap-3 bg-surface px-4.5 py-4">
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-tile-7 text-ink-600">
        <Icon size={18} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <h3 className="font-body text-[13.5px] leading-tight font-medium text-ink-600">{label}</h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <b className="text-[22px] leading-none font-bold tracking-tight text-ink-950 tabular-nums">{share(numbers.share)}</b>
          {change !== null && <Delta value={change} inverse />}
        </p>
        <p className="mt-2 text-[13px] leading-snug text-ink-600">{text}</p>
        <p className="mt-auto flex flex-wrap items-center gap-x-3 pt-2 text-[13px] text-ink-500">
          {numbers.count !== null && <span>{plural(numbers.count, 'time')}</span>}
          {recordings && (
            <a href={recordings} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center font-semibold text-accent-ink hover:underline">
              Watch recordings<span className="sr-only"> with {label.toLowerCase()} (opens Clarity in a new tab)</span>
            </a>
          )}
        </p>
      </div>
    </li>
  );
}

const COLUMNS: AdminColumn<ClarityRow>[] = [
  { key: 'name', header: 'Name', phone: 'title', cell: (row) => <span className="font-medium">{row.name || 'Not known'}</span> },
  {
    key: 'sessions',
    header: 'Visits',
    align: 'right',
    phone: 'aside',
    className: 'tabular-nums',
    cell: (row) => (
      <>
        <b className="font-semibold text-ink-950">{number(row.sessions)}</b> <span className="text-[12.5px] text-ink-500">{percent(row.share, 0)}</span>
      </>
    ),
  },
  { key: 'scroll', header: 'Scroll depth', align: 'right', from: 'xl', className: 'tabular-nums', cell: (row) => (row.scroll === null ? '–' : percent(row.scroll, 0)) },
  ...(['rage', 'dead', 'quick_back', 'script_error'] as const).map((key): AdminColumn<ClarityRow> => ({ key, header: TROUBLE[key].label, align: 'right', from: key === 'script_error' ? 'lg' : undefined, className: 'tabular-nums', cell: (row) => troubleShare(row, key) })),
];

function Splits({ splits, days }: { splits: ClarityReport['splits']; days: number }) {
  const [by, setBy] = useState<ClarityDimension>('device');
  const { rows, known_days } = splits[by];
  return (
    <ChartCard
      title="Who is annoyed most"
      icon={<MonitorSmartphone />}
      action={<ViewSwitch label="Split by" value={by} onChange={setBy} options={(Object.keys(SPLITS) as ClarityDimension[]).map((value) => ({ value, label: SPLITS[value] }))} />}
      footer={known_days < days && rows.length > 0 ? `From ${known_days} of ${plural(days, 'day')}: Clarity did not answer every request.` : undefined}
      flush
    >
      <DataTable caption={SPLITS[by]} columns={COLUMNS} rows={rows} rowKey={(row) => row.name} empty={<EmptyState compact icon={<MonitorSmartphone />} title="Nothing known yet" text="Clarity has sent no numbers for this split." />} />
    </ChartCard>
  );
}
