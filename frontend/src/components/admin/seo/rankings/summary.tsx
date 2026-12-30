import { Eye, Medal, PieChart, Target, TrendingUp, Trophy } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { EmptyState } from '@/components/ui/empty-state';
import { shortDate } from '@/lib/admin/dates';
import { number } from '@/lib/format';
import type { SeoRankings, SeoRankingTotals } from '@/types/seo';
import { ShareBar } from '../overview/share-bar';
import { dayLabels } from '../overview/traffic';
import { BANDS, place } from './bands';
import { Moved } from './moved';

export const PERIODS = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
] as const;
export type Period = (typeof PERIODS)[number]['value'];

/** "+2 in a week" */
function Change({ now, before }: { now: number | null; before: number | null | undefined }) {
  if (now === null || before == null) return 'No earlier numbers';
  const change = Math.round((now - before) * 10) / 10;
  return change ? `${change > 0 ? '+' : '−'}${Math.abs(change)} in a week` : 'Same as a week ago';
}

export function Numbers({ totals, week_before: before }: Pick<SeoRankings, 'totals' | 'week_before'>) {
  return (
    <StatRow>
      <StatCard
        label="Average place"
        icon={<Target />}
        value={place(totals.average)}
        help="The place of all words that were shown, on average. 1 is the top of the results, and the first page ends at 10."
        note={
          totals.average !== null && before?.average != null ? (
            <span className="flex flex-wrap items-center gap-1.5">
              <Moved places={before.average - totals.average} /> in a week
            </span>
          ) : (
            'No earlier numbers'
          )
        }
      />
      <StatCard label="Places 1–3" icon={<Trophy />} value={number(totals.top3)} help="More than half of all clicks go to the first three results." note={<Change now={totals.top3} before={before?.top3} />} />
      <StatCard label="Places 1–10" icon={<Medal />} value={number(totals.top10)} help="The first page of Google. Hardly anyone looks at the second one." note={<Change now={totals.top10} before={before?.top10} />} />
      <StatCard label="Visibility" icon={<Eye />} value={totals.visibility === null ? '–' : Math.round(totals.visibility)} help="One number for all words, from 0 to 100. A word counts 100 on place 1, a little less on every place below, and nothing from place 21 on." note={<Change now={totals.visibility} before={before?.visibility} />} />
    </StatRow>
  );
}

const CHARTS = [
  { value: 'visibility', label: 'Visibility', text: 'From 0 to 100. Higher is better.' },
  { value: 'average', label: 'Average place', text: 'Place 1 is at the top, so a rising line is good.' },
  { value: 'bands', label: 'Groups', text: 'How many words stand on which places.' },
] as const;
const MOST_BARS = 45;

interface DevelopmentProps {
  series: SeoRankings['series'];
  period: Period;
  onPeriod: (period: Period) => void;
}

export function Development({ series, period, onPeriod }: DevelopmentProps) {
  const [chart, setChart] = useState<(typeof CHARTS)[number]['value']>('visibility');
  const { label, text } = CHARTS.find(({ value }) => value === chart)!;
  const step = Math.ceil(series.length / MOST_BARS);
  return (
    <ChartCard title="Development" icon={<TrendingUp />} description={text} action={<ViewSwitch label="Period" value={period} options={PERIODS} onChange={onPeriod} />}>
      <ViewSwitch label="What the chart shows" value={chart} options={CHARTS} onChange={setChart} className="mb-3.5 self-start" />
      {series.length < 2 ? (
        <EmptyState compact icon={<TrendingUp />} title="The line starts soon" text="Every day adds one point. The first ones appear when Google’s numbers of two days are here." className="my-auto" />
      ) : chart === 'bands' ? (
        <TrendChart
          key="bands"
          kind="bar"
          label="Words by place"
          series={BANDS.map(({ key, label: name, color }) => ({ key, label: name, color }))}
          data={series.filter((_, i) => (series.length - 1 - i) % step === 0).map((day) => ({ ...dayLabels(day.day), values: Object.fromEntries(BANDS.map(({ key, count }) => [key, count(day)])) }))}
        />
      ) : (
        <TrendChart
          key={chart}
          label={`${label} per day`}
          series={[{ key: 'value', label }]}
          data={series.map((day) => ({ ...dayLabels(day.day), values: { value: day[chart] } }))}
          format={chart === 'average' ? (value) => value.toFixed(1) : (value) => String(Math.round(value))}
          reversed={chart === 'average'}
        />
      )}
    </ChartCard>
  );
}

export function Groups({ totals, week_before: before, until }: { totals: SeoRankingTotals; week_before: SeoRankingTotals | null; until: string }) {
  return (
    <ChartCard title="Where the words stand" icon={<PieChart />} description={`The seven days up to ${shortDate(until)}`}>
      <ShareBar label="Words by place" legend={false} parts={BANDS.map(({ key, label, color, count }) => ({ key, label, color, value: count(totals) }))} className="[&>div]:h-3" />
      <table className="mt-3 w-full flex-1 text-sm">
        <caption className="sr-only">Words by place</caption>
        <thead className="text-left text-[13px] text-ink-600">
          <tr>
            <th scope="col" className="py-2 font-medium">
              Place
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              Words
            </th>
            <th scope="col" className="w-24 py-2 text-right font-medium">
              A week ago
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line">
          {BANDS.map(({ key, label, color, count }) => (
            <tr key={key}>
              <th scope="row" className="py-2.5 text-left font-medium text-ink-900">
                <span className="flex items-center gap-2.5">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} /> {label}
                </span>
              </th>
              <td className="py-2.5 text-right font-semibold text-ink-950 tabular-nums">{number(count(totals))}</td>
              <td className="py-2.5 text-right text-ink-600 tabular-nums">{before ? number(count(before)) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ChartCard>
  );
}
