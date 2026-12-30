import type { ReactNode } from 'react';
import { Delta } from '@/components/admin/kit/delta';
import { Hint } from '@/components/admin/kit/hint';
import { cn } from '@/lib/cn';

interface Figure {
  label: string;
  value: ReactNode;
  /** Percent against the period before; null = nothing to compare with. */
  change?: number | null;
  /** Instead of the percent. */
  note?: ReactNode;
  help?: string;
}

const COLUMNS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' };

/** Two to four numbers beside each other at the top of a card. */
export const Figures = ({ figures, className }: { figures: Figure[]; className?: string }) => (
  <dl className={cn('grid gap-x-3 gap-y-3.5 sm:gap-x-4', COLUMNS[figures.length], className)}>
    {figures.map(({ label, value, change, note, help }) => (
      <div key={label} className="min-w-0">
        <dt className="flex min-h-4.5 items-center gap-1 text-[13px] leading-tight text-ink-600">
          {label}
          {help && <Hint label={label} text={help} />}
        </dt>
        <dd className="mt-0.5 text-xl leading-tight font-bold tracking-[-0.02em] text-ink-950 tabular-nums sm:text-[22px]">{value}</dd>
        {change != null && (
          <dd className="mt-1 flex min-h-5 items-center">
            <Delta plain value={change} />
          </dd>
        )}
        {note && <dd className="mt-1 flex min-h-5 items-center text-[13px] leading-tight text-ink-500">{note}</dd>}
      </div>
    ))}
  </dl>
);
