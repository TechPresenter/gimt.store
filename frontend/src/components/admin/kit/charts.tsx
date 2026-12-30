'use client';

import type { ReactNode } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { cn } from '@/lib/cn';
import { inr, percent } from '@/lib/format';
import { CHART_COLORS, TipBox } from './chart-parts';

const OTHERS = 'var(--chart-8)';

interface DonutSlice {
  name: string;
  value: number;
  percent: number;
}

interface DonutChartProps {
  label: string;
  slices: DonutSlice[];
  /** Big text in the middle and the line below it. */
  center: ReactNode;
  centerNote?: string;
  format?: (value: number) => string;
  className?: string;
}

/** Share of a total, with the legend as a list beside it. At most eight slices; name the last "Others". */
export function DonutChart({ label, slices, center, centerNote, format = inr, className }: DonutChartProps) {
  const colors = slices.map((slice, i) => (slice.name === 'Others' ? OTHERS : (CHART_COLORS[i] ?? OTHERS)));
  return (
    <figure aria-label={label} className={cn('@container flex-1 content-center', className)}>
      <div className="grid items-center gap-x-6 gap-y-4 @sm:grid-cols-[10.5rem_minmax(0,1fr)] @sm:gap-x-4 @[29rem]:grid-cols-[13rem_minmax(0,1fr)] @[29rem]:gap-x-6">
        <div aria-hidden className="relative mx-auto size-50 @sm:size-42 @[29rem]:size-50 [&_*:focus]:outline-none">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart accessibilityLayer={false}>
              <Pie data={slices} dataKey="value" nameKey="name" innerRadius="70%" outerRadius="100%" startAngle={90} endAngle={-270} stroke="var(--color-surface)" strokeWidth={2} isAnimationActive={false}>
                {slices.map((slice, i) => (
                  <Cell key={slice.name} fill={colors[i]} />
                ))}
              </Pie>
              <Tooltip
                isAnimationActive={false}
                wrapperStyle={{ zIndex: 2 }}
                content={({ active, payload }) => {
                  const slice = payload?.[0]?.payload as DonutSlice | undefined;
                  return active && slice ? (
                    <TipBox title={slice.name}>
                      <p className="whitespace-nowrap text-ink-950">
                        <b className="font-semibold">{format(slice.value)}</b> · {percent(slice.percent, 1)}
                      </p>
                    </TipBox>
                  ) : null;
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <p className="text-[23px] leading-tight font-bold tracking-tight text-ink-950 tabular-nums">{center}</p>
            {centerNote && <p className="text-[13px] leading-tight text-ink-500">{centerNote}</p>}
          </div>
        </div>
        <ul className="min-w-0">
          {slices.map((slice, i) => (
            <li key={slice.name} title={`${slice.name}: ${format(slice.value)}`} className="flex items-center gap-2.5 text-[14px] text-ink-900">
              <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: colors[i] }} />
              <span className="flex min-w-0 flex-1 items-center justify-between gap-3 border-b border-line py-1.5 in-[li:last-child]:border-0">
                <span className="min-w-0 leading-snug break-words">{slice.name}</span>
                <span className="font-semibold tabular-nums">{percent(slice.percent, 1)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}
