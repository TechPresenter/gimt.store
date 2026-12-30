'use client';

import { useId } from 'react';
import { Area, Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cn } from '@/lib/cn';
import { compact, number } from '@/lib/format';
import { AXIS_TEXT, axisTicks, CHART_COLORS, COMPARE_COLOR, HiddenTable, TipBox, TipRow } from './chart-parts';

export interface TrendSeries {
  key: string;
  label: string;
  /** From the charts of the look, in fixed order; the same number keeps its colour wherever it is shown. */
  color?: string;
}
export interface TrendPoint {
  /** Below the axis: "Dec 20" */
  label: string;
  /** In the tooltip: "Dec 20, 2026" */
  title: string;
  /** null = nothing was measured; the line has a gap there. */
  values: Record<string, number | null>;
  /** The same numbers one period earlier, drawn as a dashed grey line. For one series. */
  before?: Record<string, number | null> | null;
}

interface TrendChartProps {
  /** Accessible name. */
  label: string;
  series: TrendSeries[];
  data: TrendPoint[];
  /** What the points are, for the table of screen readers. */
  across?: string;
  /** Bars for counts per hour or stacked parts of a whole; lines for everything else. */
  kind?: 'line' | 'bar';
  /** Name of the dashed line, e.g. "29 Oct – 27 Nov". */
  compareLabel?: string;
  format?: (value: number) => string;
  /** On the axis, when the full text is too long there. */
  axisFormat?: (value: number) => string;
  /** Counts have no halves. */
  whole?: boolean;
  /** Fixed ends of the axis, e.g. 0 to 100 for a score. */
  range?: [number, number];
  /** 1 at the top, for positions in search results. */
  reversed?: boolean;
  /** Dashed line across, with its name, e.g. the limit of a good score. */
  target?: { value: number; label: string };
  className?: string;
}

const shown = (value: number | null | undefined, format: (value: number) => string) => (value === null || value === undefined ? 'no data' : format(value));

/** Numbers over time on one axis, with crosshair and tooltip. Fills the height of a ChartCard, 256 px at least. */
export function TrendChart({ label, series, data, across = 'Date', kind = 'line', compareLabel, format = number, axisFormat, whole = true, range, reversed, target, className }: TrendChartProps) {
  const id = useId();
  const lines = series.map((one, i) => ({ ...one, color: one.color ?? CHART_COLORS[i] ?? CHART_COLORS[0]! }));
  const only = lines.length === 1 ? lines[0] : undefined;
  const compares = !!compareLabel && !!only && data.some((point) => (point.before?.[only.key] ?? null) !== null);
  const all = data.flatMap((point) => [...(kind === 'bar' ? [lines.reduce((sum, { key }) => sum + (point.values[key] ?? 0), 0)] : lines.map(({ key }) => point.values[key] ?? 0)), compares ? (point.before?.[only.key] ?? 0) : 0]);
  const top = Math.max(target?.value ?? 0, ...all);
  const ticks = reversed ? [1, ...axisTicks(Math.max(top, 2), true, 5).filter((tick) => tick > 1)] : range ? undefined : axisTicks(top, whole, 5);
  const onAxis = axisFormat ?? (reversed || format === number ? compact : format);
  const widest = ticks ? Math.max(...ticks.map((tick) => onAxis(tick).length)) : 4;
  const named = lines.length > 1 || compares;

  return (
    <figure aria-label={label} className={cn('relative flex min-h-64 min-w-0 flex-1 flex-col', className)}>
      {named && (
        <figcaption aria-hidden className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-600">
          {lines.map((line) => (
            <span key={line.key} className="flex items-center gap-1.5">
              <span className={kind === 'bar' ? 'size-2.5 rounded-[3px]' : 'h-0.75 w-3.5 rounded-full'} style={{ background: line.color }} /> {line.label}
            </span>
          ))}
          {compares && (
            <span className="flex items-center gap-1.5">
              <span className="w-3.5 border-t-2 border-dashed" style={{ borderColor: COMPARE_COLOR }} /> {compareLabel}
            </span>
          )}
        </figcaption>
      )}
      <div aria-hidden className="relative min-h-0 flex-1 [&_*:focus]:outline-none">
        <div className="absolute inset-0">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} accessibilityLayer={false} margin={{ top: 8, right: 10, bottom: 0, left: 0 }} barCategoryGap="22%">
              <defs>
                <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                  <stop stopColor={only?.color} stopOpacity={0.2} />
                  <stop offset="1" stopColor={only?.color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--color-line)" />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--color-edge)' }} tick={AXIS_TEXT} tickMargin={9} interval="preserveStartEnd" minTickGap={26} />
              <YAxis
                width={Math.max(32, widest * 7.5 + 15)}
                tickLine={false}
                axisLine={false}
                tick={AXIS_TEXT}
                tickFormatter={onAxis}
                reversed={reversed}
                allowDecimals={!whole}
                {...(ticks ? { ticks, domain: [reversed ? 1 : 0, ticks.at(-1) ?? 1], interval: 0 as const } : { domain: range })}
              />
              <Tooltip
                cursor={kind === 'bar' ? { fill: 'var(--color-brand-500)', fillOpacity: 0.06 } : { stroke: 'var(--color-brand-300)', strokeWidth: 1 }}
                isAnimationActive={false}
                wrapperStyle={{ zIndex: 3 }}
                content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as TrendPoint | undefined;
                  if (!active || !point) return null;
                  return (
                    <TipBox title={point.title}>
                      {lines.map((line) => (
                        <TipRow key={line.key} name={line.label} color={line.color} value={shown(point.values[line.key], format)} />
                      ))}
                      {compares && <TipRow name={compareLabel} color={COMPARE_COLOR} dashed value={shown(point.before?.[only.key], format)} />}
                      {target && <TipRow name={target.label} value={format(target.value)} />}
                    </TipBox>
                  );
                }}
              />
              {compares && <Line dataKey={(point: TrendPoint) => point.before?.[only.key]} type="monotone" stroke={COMPARE_COLOR} strokeWidth={2} strokeDasharray="5 4" dot={false} activeDot={{ r: 4, fill: COMPARE_COLOR, stroke: 'var(--color-surface)', strokeWidth: 2 }} isAnimationActive={false} />}
              {lines.map((line, i) => {
                const value = (point: TrendPoint) => point.values[line.key];
                if (kind === 'bar') return <Bar key={line.key} dataKey={value} stackId="all" fill={line.color} stroke="var(--color-surface)" strokeWidth={lines.length > 1 ? 1 : 0} radius={i === lines.length - 1 ? [4, 4, 0, 0] : 0} maxBarSize={24} isAnimationActive={false} />;
                const dots = {
                  dot: data.length < 3 ? { r: 4, fill: line.color, stroke: 'var(--color-surface)', strokeWidth: 2 } : false,
                  activeDot: { r: 5, fill: line.color, stroke: 'var(--color-surface)', strokeWidth: 2 },
                };
                return only && !reversed ? (
                  <Area key={line.key} dataKey={value} type="monotone" stroke={line.color} strokeWidth={2.25} fill={`url(#${id})`} {...dots} isAnimationActive={false} />
                ) : (
                  <Line key={line.key} dataKey={value} type="monotone" stroke={line.color} strokeWidth={2.25} {...dots} isAnimationActive={false} />
                );
              })}
              {target && <ReferenceLine y={target.value} stroke="var(--color-ink-500)" strokeWidth={1.5} strokeDasharray="6 4" label={{ value: target.label, position: 'insideTopRight', fill: 'var(--color-ink-600)', fontSize: 12 }} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
      <HiddenTable
        caption={label}
        head={[across, ...lines.map((line) => line.label), ...(compares ? [compareLabel] : [])]}
        rows={data.map((point) => [point.title, ...lines.map((line) => shown(point.values[line.key], format)), ...(compares ? [shown(point.before?.[only.key], format)] : [])])}
      />
    </figure>
  );
}
