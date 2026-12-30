import { ChartSpline, Search } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { EmptyState } from '@/components/ui/empty-state';
import { rangeText, shortDate } from '@/lib/admin/dates';
import { inr, inrCompact, number } from '@/lib/format';
import type { SeoOverview } from '@/types/seo';
import { changeOf } from '../../analytics/shared/use-traffic';
import { Moved } from '../rankings/moved';
import { Figures } from './figures';

/** "Dec 20" below the axis, "Dec 20, 2026" in the tooltip. */
export const dayLabels = (day: string) => ({ label: shortDate(day).split(',')[0]!, title: shortDate(day) });

/** Long amounts do not fit beside two other numbers on a phone. */
const money = (value: number) => (value < 1e6 ? inr(Math.round(value)) : inrCompact(value));

export const Organic = ({ organic, className }: { organic: SeoOverview['organic']; className?: string }) => (
  <ChartCard
    title="Search engine visits"
    icon={<ChartSpline />}
    description={organic ? rangeText(organic) : undefined}
    help="Visitors who came from the free results of Google, Bing and others, counted by the shop itself. Paid ads are not part of it."
    viewAll={organic ? '/admin/analytics/sources' : undefined}
    className={className}
  >
    {!organic ? (
      <EmptyState compact icon={<ChartSpline />} title="No whole day has been counted yet" text="The first visits from search engines appear here tomorrow." className="my-auto" />
    ) : (
      <>
        <Figures
          figures={[
            { label: 'Visits', value: number(organic.now.visits), change: organic.before && changeOf(organic.now.visits, organic.before.visits) },
            { label: 'Orders', value: number(organic.now.orders), change: organic.before && changeOf(organic.now.orders, organic.before.orders), help: 'Orders placed during these visits.' },
            { label: 'Revenue', value: money(organic.now.revenue), change: organic.before && changeOf(organic.now.revenue, organic.before.revenue) },
          ]}
          className="mb-4.5"
        />
        {organic.now.visits ? (
          <TrendChart label={`Visits from search engines, ${rangeText(organic)}`} series={[{ key: 'visits', label: 'Visits' }]} data={organic.series.map(({ day, visits }) => ({ ...dayLabels(day), values: { visits } }))} className="min-h-56!" />
        ) : (
          <EmptyState compact icon={<ChartSpline />} title="Nobody came from a search engine" text="A new shop needs some weeks until search engines show it. A longer period may have more." className="my-auto" />
        )}
      </>
    )}
  </ChartCard>
);

const SERIES = [
  { value: 'clicks', label: 'Clicks', color: 'var(--chart-2)' },
  { value: 'impressions', label: 'Shown', color: 'var(--chart-5)' },
] as const;

/** For a shop that is connected with Search Console, or was. */
export function Google({ google }: { google: SeoOverview['google'] }) {
  const [shown, setShown] = useState<(typeof SERIES)[number]['value']>('clicks');
  const { label, color } = SERIES.find(({ value }) => value === shown)!;
  const { now, before } = google ?? {};
  return (
    <ChartCard
      title="Google search"
      icon={<Search />}
      description={google ? rangeText(google) : undefined}
      viewAll={google ? '/admin/seo/search' : undefined}
      action={google && now && <ViewSwitch label="Number in the chart" value={shown} onChange={setShown} options={SERIES} className="sm:ml-auto" />}
    >
      {!google || !now ? (
        <EmptyState compact icon={<Search />} title={google ? 'No numbers for this period' : 'Google’s numbers are on their way'} text={google ? 'Google has not shown the shop in these days. A longer period may have more.' : 'They are fetched every night. The first ones appear here tomorrow, and Google is always two or three days behind.'} className="my-auto" />
      ) : (
        <>
          <Figures
            figures={[
              { label: 'Clicks', value: number(now.clicks), change: before && changeOf(now.clicks, before.clicks), help: 'How often somebody opened the shop from the results of Google.' },
              { label: 'Shown', value: number(now.impressions), change: before && changeOf(now.impressions, before.impressions), help: 'How often a page of the shop stood in the results, also when nobody clicked it.' },
              {
                label: 'Place',
                value: now.position === null ? '–' : now.position.toFixed(1),
                note: now.position !== null && before?.position != null && <Moved places={before.position - now.position} />,
                help: 'The place of the shop in the results, on average. 1 is the top, and the first page ends at 10.',
              },
            ]}
            className="mb-4.5"
          />
          <TrendChart label={`${label} per day, ${rangeText(google)}`} series={[{ key: 'shown', label: shown === 'clicks' ? 'Clicks' : 'Times shown', color }]} data={google.series.map((day) => ({ ...dayLabels(day.day), values: { shown: day[shown] } }))} className="min-h-56!" />
        </>
      )}
    </ChartCard>
  );
}
