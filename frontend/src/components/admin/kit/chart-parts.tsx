import type { ReactNode } from 'react';

/** Colours of app/admin/panel.css in the order of the dashboard design; the last one is for "Others". */
export const CHART_COLORS = [1, 2, 3, 4, 5, 6, 7, 8].map((number) => `var(--chart-${number})`);
/** The period before, a target, an average: always grey, never a colour of the data. */
export const COMPARE_COLOR = 'color-mix(in srgb, var(--color-ink-500) 60%, var(--color-surface))';

/** Even steps of 1, 2, 2.5 or 5 (times ten, a hundred, …) from 0 up to `max`, so that the labels are easy to read. */
export function axisTicks(max: number, whole = false, steps = 6): number[] {
  const rough = Math.max(max, whole ? 1 : 1e-6) / steps;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough * (1 - 1e-9) && (!whole || Number.isInteger(n))) ?? 1;
  return Array.from({ length: Math.ceil(Math.max(max, step) / step - 1e-9) + 1 }, (_, i) => Number((i * step).toPrecision(12)));
}

export const AXIS_TEXT = { fill: 'var(--color-ink-600)', fontSize: 12.5 };

/** The same numbers as a table for screen readers. The box around it keeps the table from making the page longer. */
export function HiddenTable({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((title) => (
              <th key={title} scope="col">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((value, at) => (
                <td key={at}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const TipBox = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="min-w-36 rounded-xl border border-panel-line bg-surface px-3 py-2.5 text-[13px] leading-5 text-ink-600 shadow-lift">
    <p className="mb-1 font-semibold whitespace-nowrap text-ink-950">{title}</p>
    {children}
  </div>
);

interface TipRowProps {
  name: string;
  value: string;
  /** Leave out for a number that has no mark of its own. */
  color?: string;
  dashed?: boolean;
}
export const TipRow = ({ name, value, color, dashed }: TipRowProps) => (
  <p className="flex items-center gap-2 whitespace-nowrap">
    {color && <span className="w-3 shrink-0 border-t-[2.5px]" style={{ borderColor: color, borderStyle: dashed ? 'dashed' : 'solid' }} />}
    <span className="min-w-0 flex-1">{name}</span>
    <b className="font-semibold text-ink-950 tabular-nums">{value}</b>
  </p>
);
