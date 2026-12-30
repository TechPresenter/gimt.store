'use client';

import { CircleAlert, CircleCheck, TrendingUp, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Hint } from '@/components/admin/kit/hint';
import { TonePill } from '@/components/admin/kit/status-pill';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/cn';
import { percent } from '@/lib/format';
import type { SeoFieldNumber, SeoMetric } from '@/types/seo';
import { FIELD_RATING, METRICS, ratingOf, RATINGS, valueText, type Rating } from './metrics';

export type Device = 'phone' | 'computer';
export const ON_DEVICE: Record<Device, string> = { phone: 'on a phone', computer: 'on a computer' };

export type CoreVital = 'lcp' | 'inp' | 'cls';
const CORE_NAMES: CoreVital[] = ['lcp', 'inp', 'cls'];

const SIGNS: Record<Rating, LucideIcon> = { good: CircleCheck, fair: TriangleAlert, poor: CircleAlert };
const SHARES = [
  { key: 'good', label: 'good', color: 'bg-mint' },
  { key: 'middling', label: 'could be better', color: 'bg-star' },
  { key: 'poor', label: 'poor', color: 'bg-rose' },
] as const;

/** All values side by side: what three of four visits had at most, how good that is, and how the visits are spread. */
export const VitalTiles = ({ label, numbers, className }: { label: string; numbers: SeoFieldNumber[]; className?: string }) => (
  <div className={cn('@container border-t border-line', className)}>
    <ul aria-label={label} className="grid gap-px overflow-hidden rounded-b-panel bg-line @xl:grid-cols-2 @4xl:grid-cols-5">
      {numbers.map(({ name, p75, rating, ...shares }) => {
        const { label: title, text, good, poor } = METRICS[name];
        const { label: word, tone } = RATINGS[FIELD_RATING[rating]];
        const Sign = SIGNS[FIELD_RATING[rating]];
        return (
          <li key={name} className="flex flex-col gap-2.5 bg-surface px-4.5 py-4 @xl:max-@4xl:last:odd:col-span-2">
            <span className="flex items-center gap-1 text-[13.5px] leading-tight font-medium text-ink-600">
              {title}
              <Hint label={title} text={`${text}. Good up to ${valueText(name, good)}, poor above ${valueText(name, poor)}.`} />
            </span>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-2 @4xl:flex-col @4xl:items-start">
              <b className="text-[27px] leading-none font-bold tracking-tight text-ink-950 tabular-nums">{valueText(name, p75)}</b>
              <TonePill tone={tone}>
                <Sign size={14} aria-hidden /> {word}
              </TonePill>
            </span>
            <span className="block pt-1">
              <span aria-hidden className="flex h-1.5 gap-0.5 overflow-hidden rounded-full">
                {SHARES.map(({ key, color }) => shares[key] > 0 && <span key={key} className={color} style={{ width: `${shares[key]}%` }} />)}
              </span>
              <span className="mt-1.5 flex flex-wrap gap-x-2.5 text-xs leading-snug text-ink-600">
                {SHARES.filter(({ key }) => shares[key] >= 0.5).map(({ key, label: share }) => (
                  <span key={key} className="whitespace-nowrap">
                    {percent(shares[key])} {share}
                  </span>
                ))}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  </div>
);

/** One value in a table; the sign says the same as the colour. */
export function RatedValue({ name, value }: { name: SeoMetric; value: number | null }) {
  if (value === null) return <span className="text-ink-500">–</span>;
  const rating = ratingOf(name, value);
  const Sign = SIGNS[rating];
  return (
    <TonePill tone={RATINGS[rating].tone}>
      <Sign size={13} aria-label={RATINGS[rating].label} /> {valueText(name, value)}
    </TonePill>
  );
}

interface WeekPoint extends Record<CoreVital, number | null> {
  label: string;
  title: string;
}

/** One of the three values that Google ranks by, week by week, with the limit of a good value. */
export function HistoryCard({ title, description, weeks }: { title: string; description?: string; weeks: WeekPoint[] }) {
  const [metric, setMetric] = useState<CoreVital>('lcp');
  const { label, good } = METRICS[metric];
  const format = (value: number) => valueText(metric, value);
  return (
    <ChartCard title={title} icon={<TrendingUp />} description={description} action={<ViewSwitch label="Value in the chart" value={metric} options={CORE_NAMES.map((name) => ({ value: name, label: METRICS[name].label }))} onChange={setMetric} />}>
      {weeks.some((week) => week[metric] !== null) ? (
        <TrendChart
          label={`${label}, ${title.toLowerCase()}`}
          across="Week"
          series={[{ key: metric, label }]}
          data={weeks.map((week) => ({ label: week.label, title: week.title, values: { [metric]: week[metric] } }))}
          format={format}
          whole={metric !== 'cls'}
          target={{ value: good, label: `Good up to ${format(good)}` }}
        />
      ) : (
        <EmptyState compact icon={<TrendingUp />} title="Nothing measured in these weeks" text="The line begins with the first week that has values." className="my-auto" />
      )}
    </ChartCard>
  );
}
