'use client';

import { cn } from '@/lib/cn';
import { Delta } from './delta';

export interface Metric<K extends string> {
  key: K;
  label: string;
  value: string;
  /** Percent against the period before; null = nothing to compare with. */
  change?: number | null;
  /** Less is better. */
  inverse?: boolean;
}

interface MetricBarProps<K extends string> {
  /** Accessible name: "Number shown in the chart" */
  label: string;
  metrics: Metric<K>[];
  value: K;
  onChange: (key: K) => void;
  className?: string;
}

/** Numbers side by side on top of a chart; the chosen one is drawn below. Put it in <ChartCard flush> or <Card flush>. */
export function MetricBar<K extends string>({ label, metrics, value, onChange, className }: MetricBarProps<K>) {
  return (
    <div role="group" aria-label={label} className={cn('scrollbar-none flex overflow-x-auto border-b border-line', className)}>
      {metrics.map((metric) => {
        const on = metric.key === value;
        return (
          <button
            key={metric.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(metric.key)}
            className={cn('relative flex min-w-34 flex-1 flex-col items-start gap-1 border-r border-line px-4.5 py-3.5 text-left transition-colors last:border-r-0 focus-visible:-outline-offset-2', !on && 'hover:bg-soft')}
          >
            {on && <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-brand-600" />}
            <span className={cn('text-[13px] whitespace-nowrap', on ? 'font-medium text-ink-950' : 'text-ink-600')}>{metric.label}</span>
            <span className="text-[23px] leading-none font-semibold tracking-[-0.02em] text-ink-950 tabular-nums">{metric.value}</span>
            {metric.change !== undefined && (metric.change === null ? <span className="text-xs leading-5 text-ink-500">No earlier data</span> : <Delta plain value={metric.change} inverse={metric.inverse} />)}
          </button>
        );
      })}
    </div>
  );
}
