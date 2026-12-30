'use client';

import { useState } from 'react';
import { cn } from '@/lib/cn';
import { number } from '@/lib/format';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hour = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? 'am' : 'pm'}`;

interface HeatGridProps {
  /** Accessible name. */
  label: string;
  /** Seven days from Monday, 24 hours each. */
  values: number[][];
  /** Of the number in the line above: ['visit', 'visits'] */
  unit: [one: string, many: string];
  className?: string;
}

/** Weekdays and hours in shades of one colour. The hour under the pointer is named above; the busiest one until then. */
export function HeatGrid({ label, values, unit, className }: HeatGridProps) {
  const [at, setAt] = useState<[day: number, hour: number] | null>(null);
  const top = Math.max(0, ...values.flat());
  const busiest = values.flatMap((row, day) => row.map((value, h): [number, number, number] => [day, h, value])).reduce((best, cell) => (cell[2] > best[2] ? cell : best), [0, 0, -1]);
  const [day, h] = at ?? busiest;
  const value = values[day]?.[h] ?? 0;
  return (
    <figure aria-label={label} className={cn('min-w-0', className)}>
      <figcaption className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[13px] text-ink-600">
        <span>
          {!at && top > 0 && 'Busiest: '}
          <b className="font-semibold text-ink-950">
            {DAYS[day]}, {hour(h)} – {hour(h + 1)}
          </b>
          {' · '}
          {number(value)} {value === 1 ? unit[0] : unit[1]}
        </span>
        <span aria-hidden className="flex items-center gap-1 text-xs">
          Fewer
          {[0, 25, 50, 75, 100].map((share) => (
            <span key={share} className="size-3 rounded-[3px]" style={{ background: shade(share / 100) }} />
          ))}
          More
        </span>
      </figcaption>
      <div className="scrollbar-none relative overflow-x-auto" onMouseLeave={() => setAt(null)}>
        <table className="w-full min-w-136 table-fixed border-separate border-spacing-[2px] text-[11.5px] text-ink-600">
          <thead aria-hidden>
            <tr>
              <th className="w-9" />
              {Array.from({ length: 24 }, (_, i) => (
                <th key={i} className="h-4 overflow-visible text-left font-normal whitespace-nowrap">
                  {i % 3 === 0 && hour(i).replace(' ', '')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {values.map((row, d) => (
              <tr key={d}>
                <th scope="row" className="pr-1.5 text-left font-medium">
                  <span aria-hidden>{DAYS[d]?.slice(0, 3)}</span>
                  <span className="sr-only">{DAYS[d]}</span>
                </th>
                {row.map((count, i) => (
                  <td key={i} onMouseEnter={() => setAt([d, i])} onClick={() => setAt([d, i])} className={cn('h-6.5 rounded-[4px] p-0', at?.[0] === d && at[1] === i && 'outline-2 outline-ink-900/70')} style={{ background: shade(top ? count / top : 0) }}>
                    <span className="sr-only">
                      {hour(i)}: {number(count)}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

const shade = (share: number) => (share ? `color-mix(in srgb, var(--chart-1) ${Math.round(12 + share * 88)}%, var(--color-surface))` : 'var(--color-tile-7)');
