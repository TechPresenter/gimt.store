'use client';

import { ChartColumn, ChartLine, ChartPie } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DonutChart } from '@/components/admin/kit/charts';
import { RankList } from '@/components/admin/kit/rank-list';
import { ErrorState } from '@/components/admin/kit/states';
import { TrendChart, type TrendPoint } from '@/components/admin/kit/trend-chart';
import { Skeleton } from '@/components/ui/skeleton';
import { rangeText } from '@/lib/admin/dates';
import { inrCompact, number, percent } from '@/lib/format';
import type { AnalyticsOverview, CustomReport, Dimension, ReportConfig, ReportMetric, TrafficRow } from '@/types/analytics';
import type { DailyMetric } from '../shared/metric-chart';
import { DIMENSIONS, metricLabel, METRICS } from '../shared/names';
import { rankRows } from '../shared/traffic-table';
import { MAX_DAYS, useReport, type Traffic } from '../shared/use-traffic';
import { addsUp, isTime } from './config';

interface ChartProps {
  config: ReportConfig;
  report: CustomReport;
  traffic: Traffic;
}

const BARS = 10;
/** Parts of the ring; what is left becomes "Others". */
const PARTS = 5;
const DAILY: readonly ReportMetric[] = ['visitors', 'sessions', 'views', 'orders', 'revenue'] satisfies DailyMetric[];
const isDaily = (metric: ReportMetric): metric is DailyMetric => DAILY.includes(metric);
const RATES: ReportMetric[] = ['bounce_rate', 'returning_rate', 'conversion_rate'];

export function ReportChart(props: ChartProps) {
  const { chart, by, sort } = props.config;
  if (chart === 'share') return <Share {...props} />;
  if (isTime(by)) return <Times {...props} />;
  if (chart === 'line') return <OverTime {...props} />;
  const { format } = METRICS[sort];
  const label = metricLabel(sort, by);
  return (
    <ChartCard title={`${label} by ${DIMENSIONS[by].toLowerCase()}`} description={props.report.rows.length > BARS ? `The first ${BARS}` : undefined} icon={<ChartColumn />}>
      <RankList
        label={`${label} by ${DIMENSIONS[by].toLowerCase()}`}
        format={format}
        rows={rankRows(props.report.rows.slice(0, BARS), by, props.traffic).map((row, i) => ({ ...row, value: props.report.rows[i]![sort] ?? 0, note: undefined }))}
      />
    </ChartCard>
  );
}

/** Below the axis: "Dec 20" of "Dec 20, 2026", "Mon", "14:00" */
const short = (row: TrafficRow, by: Dimension) => (by === 'day' ? row.label.split(',')[0]! : by === 'weekday' ? row.label.slice(0, 3) : row.label.slice(0, 5));

const looks = (metric: ReportMetric) => ({
  format: METRICS[metric].format,
  whole: ['visitors', 'sessions', 'views', 'orders'].includes(metric),
  ...(metric === 'revenue' && { axisFormat: inrCompact }),
  ...(RATES.includes(metric) && { axisFormat: (value: number) => percent(value, 1) }),
  ...(DAILY.includes(metric) && metric !== 'revenue' && { format: number }),
});

const pointsOf = (rows: TrafficRow[], by: Dimension, metric: ReportMetric): TrendPoint[] => rows.map((row) => ({ label: short(row, by), title: row.note ? `${row.note}, ${row.label}` : row.label, values: { [metric]: row[metric] } }));

/** Days, weekdays or hours, in their order. */
function Times({ config: { by, sort, chart }, report, traffic }: ChartProps) {
  const { label } = METRICS[sort];
  const title = `${label} by ${DIMENSIONS[by].toLowerCase()}`;
  return (
    <ChartCard title={title} description={rangeText(traffic.range)} icon={chart === 'line' ? <ChartLine /> : <ChartColumn />}>
      <TrendChart label={title} kind={chart === 'line' ? 'line' : 'bar'} series={[{ key: sort, label }]} data={pointsOf(report.rows, by, sort)} {...looks(sort)} />
    </ChartCard>
  );
}

/** The main number of all rows together, day by day. */
function OverTime({ config: { sort }, traffic }: ChartProps) {
  const { label } = METRICS[sort];
  const by = traffic.range.from === traffic.range.to ? 'hour' : 'day';
  const daily = isDaily(sort);
  const overview = useReport<AnalyticsOverview>(daily ? 'overview' : null, traffic.query);
  const days = useReport<CustomReport>(daily ? null : 'report', { ...traffic.query, by, sort: 'label', limit: MAX_DAYS });
  const { error, reload } = daily ? overview : days;
  const data = daily ? overview.data?.series.map((point): TrendPoint => ({ label: point.label, title: point.title, values: { [sort]: point[sort] }, before: point.before && { [sort]: point.before[sort] } })) : days.data && pointsOf(days.data.rows, by, sort);
  return (
    <ChartCard title={`${label} over time`} description="All rows together" icon={<ChartLine />}>
      {error ? <ErrorState compact message={error.message} onRetry={reload} /> : !data ? <Skeleton className="h-64 rounded-xl" /> : <TrendChart label={`${label}, ${rangeText(traffic.range)}`} series={[{ key: sort, label }]} data={data} compareLabel={traffic.compareLabel} {...looks(sort)} />}
    </ChartCard>
  );
}

/** Parts of a whole. Only numbers whose rows add up have one, so a rate becomes the visits behind it. */
function Share({ config: { by, sort }, report: { rows, totals } }: ChartProps) {
  const metric = addsUp(by, sort) ? sort : addsUp(by, 'sessions') ? 'sessions' : 'views';
  const { label, format } = METRICS[metric];
  const all = totals[metric] ?? 0;
  const sorted = [...rows].sort((a, b) => (b[metric] ?? 0) - (a[metric] ?? 0)).filter((row) => row[metric]);
  const top = sorted.slice(0, sorted.length > PARTS + 1 || rows.length < sorted.length ? PARTS : PARTS + 1);
  const rest = all - top.reduce((sum, row) => sum + (row[metric] ?? 0), 0);
  const slices = top.map((row) => ({ name: row.note && by !== 'day' ? `${row.label}, ${row.note}` : row.label, value: row[metric] ?? 0 }));
  if (rest > 0.5) slices.push({ name: 'Others', value: rest });
  return (
    <ChartCard title={`Share of ${label.toLowerCase()}`} description={metric === sort ? undefined : `${METRICS[sort].label} cannot be added up, so the ring shows the ${label.toLowerCase()}.`} icon={<ChartPie />}>
      {all > 0 ? <DonutChart label={`Share of ${label.toLowerCase()} by ${DIMENSIONS[by].toLowerCase()}`} slices={slices.map((slice) => ({ ...slice, percent: (slice.value / all) * 100 }))} center={metric === 'revenue' ? inrCompact(all) : format(all)} centerNote={label} format={format} /> : <p className="py-10 text-center text-sm">No {label.toLowerCase()} in this period.</p>}
    </ChartCard>
  );
}
