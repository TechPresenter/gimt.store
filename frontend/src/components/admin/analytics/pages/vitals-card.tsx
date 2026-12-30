import { Gauge } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { Hint } from '@/components/admin/kit/hint';
import { TonePill } from '@/components/admin/kit/status-pill';
import { FIELD_RATING, METRICS, RATINGS, valueText } from '@/components/admin/seo/speed/metrics';
import { EmptyState } from '@/components/ui/empty-state';
import { number, percent } from '@/lib/format';
import type { VitalNumbers } from '@/types/analytics';

const PARTS = [
  { key: 'good', label: 'good', color: 'bg-mint' },
  { key: 'middling', label: 'could be better', color: 'bg-star' },
  { key: 'poor', label: 'poor', color: 'bg-rose' },
] as const;

/** Speed as the visitors of the page felt it, with Google's limits. */
export function VitalsCard({ vitals }: { vitals: VitalNumbers[] }) {
  const measured = vitals.filter((vital) => vital.p75 !== null);
  return (
    <ChartCard title="How fast it feels" icon={<Gauge />} help="Measured in the browsers of real visitors: three out of four had this value or a better one">
      {measured.length ? (
        <ul className="grid flex-1 content-start divide-y divide-line">
          {measured.map((vital) => {
            const rating = vital.rating && RATINGS[FIELD_RATING[vital.rating]];
            return (
              <li key={vital.name} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="flex min-w-0 flex-1 basis-40 items-center gap-1 text-[13.5px] font-medium text-ink-950">
                    {METRICS[vital.name].label}
                    <Hint label={METRICS[vital.name].label} text={`${METRICS[vital.name].text}. Good up to ${valueText(vital.name, METRICS[vital.name].good)}, poor above ${valueText(vital.name, METRICS[vital.name].poor)}. ${number(vital.samples)} measurements.`} />
                  </span>
                  <b className="text-[15px] font-bold text-ink-950 tabular-nums">{valueText(vital.name, vital.p75!)}</b>
                  {rating && <TonePill tone={rating.tone}>{rating.label}</TonePill>}
                </div>
                <div aria-hidden className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
                  {PARTS.map(({ key, color }) => vital[key] > 0 && <span key={key} className={color} style={{ width: `${vital[key]}%` }} />)}
                </div>
                <p className="mt-1.5 text-xs text-ink-600">{PARTS.filter(({ key }) => vital[key] > 0).map(({ key, label }) => `${percent(vital[key])} ${label}`).join(' · ')}</p>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState compact icon={<Gauge />} title="Not measured yet" text="Browsers measure the speed by themselves while people read the page. The first values appear after a few visits." className="my-auto" />
      )}
    </ChartCard>
  );
}
