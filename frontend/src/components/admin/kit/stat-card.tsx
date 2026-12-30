'use client';

import { createContext, use, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Delta } from './delta';
import { Hint } from './hint';

const TilesContext = createContext(false);

interface StatCardProps {
  label: string;
  value: ReactNode;
  /** Lucide icon; its size comes from here. */
  icon?: ReactNode;
  /** Percent against the period before; null = nothing to compare with. Leave out to hide the line. */
  change?: number | null;
  /** Less is better, e.g. returns or the bounce rate. */
  inverse?: boolean;
  /** "vs the 30 days before", for the mouse and for screen readers. */
  compare?: string;
  /** Text instead of the change, e.g. "12 waiting". */
  note?: ReactNode;
  /** One sentence behind a small "i", where the label alone can be misread. */
  help?: string;
  className?: string;
}

/** One number: what it is, how much, how it changed. Always inside a StatRow, which decides how it looks. */
export function StatCard(props: StatCardProps) {
  return use(TilesContext) ? <Tile {...props} /> : <Cell {...props} />;
}

const Change = ({ change, inverse, compare, tile }: Pick<StatCardProps, 'change' | 'inverse' | 'compare'> & { tile?: boolean }) =>
  change === undefined || change === null ? null : (
    <span title={compare}>
      <Delta plain value={change} inverse={inverse} className={tile ? 'text-current!' : undefined} />
      {compare && <span className="sr-only">{compare}</span>}
    </span>
  );

function Tile({ label, value, icon, note, help, className, ...change }: StatCardProps) {
  return (
    <div className={cn('relative flex min-h-25 min-w-0 items-center gap-3 overflow-hidden rounded-panel bg-linear-135 from-(--from) to-(--to) p-3.5 text-white max-sm:gap-2.5 max-sm:p-3', className)}>
      <span aria-hidden className="absolute -top-10 -right-6 size-28 rounded-full bg-white/8" />
      {icon && (
        <span aria-hidden className="flex size-10.5 shrink-0 items-center justify-center rounded-xl bg-white/16 max-sm:hidden [&_svg]:size-5.5">
          {icon}
        </span>
      )}
      <div className="relative min-w-0">
        <div className="flex items-center gap-1 text-sm leading-tight font-semibold [&_button]:text-white">
          <p>{label}</p>
          {help && <Hint label={label} text={help} />}
        </div>
        <p className="mt-0.75 text-[21px] leading-tight font-bold tracking-[-0.015em] tabular-nums sm:text-[23px]">{value}</p>
        {note !== undefined ? <p className="text-[13px] leading-snug">{note}</p> : <Change {...change} tile />}
      </div>
    </div>
  );
}

function Cell({ label, value, icon, note, help, className, ...change }: StatCardProps) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3 px-4 py-3.5 shadow-[0_0_0_1px_var(--color-line)]', className)}>
      {icon && (
        <span aria-hidden className="shrink-0 text-accent [&_svg]:size-5">
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <p className="text-[19px] leading-tight font-bold tracking-[-0.01em] text-ink-950 tabular-nums sm:text-[21px]">{value}</p>
          <Change {...change} />
        </div>
        <div className="mt-0.5 flex items-center gap-1 text-[13.5px] leading-tight text-ink-600">
          <p>{label}</p>
          {help && <Hint label={label} text={help} />}
        </div>
        {note !== undefined && <p className="mt-0.5 text-[12.5px] leading-snug text-ink-500">{note}</p>}
      </div>
    </div>
  );
}

const COLUMNS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-1 sm:grid-cols-3', 4: 'grid-cols-2 xl:grid-cols-4', 5: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5', 6: 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6' };

interface StatRowProps {
  columns?: 2 | 3 | 4 | 5 | 6;
  /** Coloured tiles, for the most important numbers of an overview; otherwise one white strip. */
  tiles?: boolean;
  className?: string;
  children: ReactNode;
}

/** The numbers of a page side by side: two in a row on phones. */
export const StatRow = ({ columns = 4, tiles = false, className, children }: StatRowProps) => (
  <TilesContext value={tiles}>
    <div className={cn('grid', COLUMNS[columns], tiles ? 'stat-tiles gap-3' : 'overflow-hidden rounded-panel border border-panel-line bg-surface shadow-card', className)}>{children}</div>
  </TilesContext>
);
