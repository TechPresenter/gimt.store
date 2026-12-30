'use client';

import { ChartSpline } from 'lucide-react';
import { useState } from 'react';
import { Delta } from '@/components/admin/kit/delta';
import { Hint } from '@/components/admin/kit/hint';
import { MetricBar } from '@/components/admin/kit/metric-bar';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { rangeText } from '@/lib/admin/dates';
import { inr, inrCompact } from '@/lib/format';
import type { TrafficPoint } from '@/types/analytics';
import { METRICS } from './names';
import { changeOf, type Traffic } from './use-traffic';

/** Numbers that a report has for every day. */
export type DailyMetric = 'visitors' | 'sessions' | 'views' | 'orders' | 'revenue';

export interface Fact {
  label: string;
  value: string;
  /** Percent against the period before; null = nothing to compare with. */
  change: number | null;
  /** Less is better. */
  inverse?: boolean;
  help: string;
}

interface MetricChartProps {
  traffic: Traffic;
  /** Can be chosen for the chart; the first one is shown at the start. */
  metrics: [DailyMetric, ...DailyMetric[]];
  totals: Partial<Record<DailyMetric, number>>;
  before: Partial<Record<DailyMetric, number>>;
  series: TrafficPoint[];
  /** Averages and rates without a course over time, beside the chart. */
  facts: Fact[];
}

/** The numbers of a period: those with a course over time on top of their chart, the others beside it. */
export function MetricChart({ traffic, metrics, totals, before, series, facts }: MetricChartProps) {
  const [metric, setMetric] = useState(metrics[0]);
  const { label } = METRICS[metric];
  const isMoney = metric === 'revenue';
  return (
    <Card flush className="overflow-hidden rounded-panel!">
      <MetricBar
        label="Number shown in the chart"
        value={metric}
        onChange={setMetric}
        metrics={metrics.map((key) => ({ key, label: METRICS[key].label, value: METRICS[key].format(totals[key] ?? 0), change: changeOf(totals[key] ?? 0, before[key] ?? 0) }))}
      />
      <div className="grid lg:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="flex min-w-0 flex-col p-4.5">
          {totals[metric] || before[metric] ? (
            <TrendChart
              label={`${label}, ${rangeText(traffic.range)}`}
              series={[{ key: metric, label }]}
              data={series.map((point) => ({ label: point.label, title: point.title, values: { [metric]: point[metric] }, before: point.before && { [metric]: point.before[metric] } }))}
              compareLabel={traffic.compareLabel}
              className="min-h-72!"
              {...(isMoney && { format: inr, axisFormat: inrCompact, whole: false })}
            />
          ) : (
            <EmptyState compact icon={<ChartSpline />} title={`${label}: nothing in this period`} text="Choose a longer period, or remove a filter." className="my-auto min-h-72 justify-center" />
          )}
        </div>
        <dl className="grid grid-cols-2 border-line max-lg:border-t lg:auto-rows-fr lg:grid-cols-1 lg:border-l">
          {facts.map((fact) => (
            <div key={fact.label} className="flex min-w-0 flex-col justify-center gap-1 border-line px-4.5 py-3 not-first:border-t max-lg:odd:border-r max-lg:nth-2:border-t-0">
              <dt className="flex items-center gap-1 text-[13px] leading-tight font-medium text-ink-600">
                {fact.label}
                <Hint label={fact.label} text={fact.help} />
              </dt>
              <dd className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xl leading-tight font-bold tracking-tight text-ink-950 tabular-nums">
                {fact.value}
                {fact.change !== null && <Delta value={fact.change} inverse={fact.inverse} />}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}
