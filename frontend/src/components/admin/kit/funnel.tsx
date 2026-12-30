import { ArrowDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { number, percent } from '@/lib/format';

export interface FunnelRow {
  key: string;
  label: string;
  icon?: ReactNode;
  value: number;
  /** Percent of the first step. */
  share: number;
  /** Percent of the step before; null for the first. */
  from_previous: number | null;
}

interface FunnelProps {
  label: string;
  steps: FunnelRow[];
  /** "visits": what is counted. */
  unit: string;
  className?: string;
}

/** Steps to a goal from top to bottom, with how many went on and how many were lost between two of them. */
export function Funnel({ label, steps, unit, className }: FunnelProps) {
  // The step that loses most, seen from the one before it, is worth looking at first.
  const worst = steps.slice(1).reduce<FunnelRow | null>((low, step) => (step.from_previous !== null && step.from_previous < (low?.from_previous ?? 100) ? step : low), null);
  return (
    <ol aria-label={label} className={cn('grid', className)}>
      {steps.map((step, i) => {
        const lost = i ? (steps[i - 1]?.value ?? 0) - step.value : 0;
        return (
          <li key={step.key}>
            {i > 0 && step.from_previous !== null && (
              <p className="flex items-center gap-2 py-1.5 pl-2 text-[12.5px] text-ink-600">
                <ArrowDown size={14} aria-hidden className="text-ink-500" />
                <span>
                  <b className="font-semibold text-ink-900">{percent(step.from_previous, 1)}</b> went on
                </span>
                {lost > 0 && (
                  <span className={cn('rounded-full px-2 py-0.5', step === worst ? 'bg-rose-soft font-medium text-rose-ink' : 'bg-tile-7')}>
                    {number(lost)} left{step === worst && ', the largest loss'}
                  </span>
                )}
              </p>
            )}
            <div className="relative flex min-h-12 items-center gap-3 overflow-hidden rounded-xl bg-soft px-3.5 py-2">
              <span aria-hidden className="absolute inset-y-0 left-0 rounded-xl" style={{ width: `${Math.max(1, step.share)}%`, background: 'color-mix(in srgb, var(--chart-1) 17%, var(--color-surface))' }} />
              {step.icon && <span className="relative text-accent [&_svg]:size-5">{step.icon}</span>}
              <span className="relative min-w-0 flex-1 text-sm font-medium text-ink-950">{step.label}</span>
              <span className="relative text-right leading-tight">
                <span className="block text-base font-bold text-ink-950 tabular-nums">
                  {number(step.value)}
                  <span className="sr-only"> {unit}</span>
                </span>
                <span className="block text-xs text-ink-600 tabular-nums">{percent(step.share, 1)}</span>
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
