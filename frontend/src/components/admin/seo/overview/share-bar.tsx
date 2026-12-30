import { cn } from '@/lib/cn';
import { number } from '@/lib/format';

interface Share {
  key: string;
  label: string;
  value: number;
  color: string;
}

/** A state keeps its colour in every look of the panel; the colours of the charts change with it. */
export const STATE_COLORS = { good: 'var(--color-mint)', fair: 'var(--color-star)', poor: 'var(--color-rose)', open: 'var(--chart-8)' } as const;

interface ShareBarProps {
  /** Accessible name; the legend is read out with it. */
  label: string;
  parts: Share[];
  /** Names and numbers below the bar. Without them the numbers have to stand beside it. */
  legend?: boolean;
  format?: (value: number) => string;
  className?: string;
}

/** Parts of a whole in one bar, with their names and numbers below. */
export function ShareBar({ label, parts, legend = true, format = number, className }: ShareBarProps) {
  const shown = parts.filter(({ value }) => value > 0);
  return (
    <figure aria-label={label} className={className}>
      <div aria-hidden className={cn('flex gap-0.5 overflow-hidden rounded-full bg-track', legend ? 'h-3' : 'h-1.5')}>
        {shown.map(({ key, label: name, value, color }) => (
          <span key={key} title={`${name}: ${format(value)}`} className="h-full min-w-1" style={{ flexGrow: value, flexBasis: 0, background: color }} />
        ))}
      </div>
      {legend && (
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[13px] text-ink-600">
          {shown.map(({ key, label: name, value, color }) => (
            <li key={key} className="flex items-center gap-1.75">
              <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
              {name} <b className="font-semibold text-ink-950 tabular-nums">{format(value)}</b>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
