import { PRESETS, presetRange, rangeText, type DateRange, type PresetKey } from '@/lib/admin/dates';
import type { Dimension, ReportConfig, ReportMetric, TrafficFilter } from '@/types/analytics';
import { DIMENSIONS, FILTER_NAMES, isOfViews, METRICS } from '../shared/names';
import { countedOf, type Traffic } from '../shared/use-traffic';

export const GROUPS: { label: string; items: Dimension[] }[] = [
  { label: 'Where visits come from', items: ['channel', 'source', 'referrer', 'campaign', 'medium', 'term', 'content'] },
  { label: 'What they look at', items: ['page', 'landing', 'exit', 'kind', 'product'] },
  { label: 'Where people are', items: ['country', 'region', 'city', 'language'] },
  { label: 'What they use', items: ['device', 'browser', 'os', 'screen'] },
  { label: 'Who and when', items: ['visitor', 'day', 'weekday', 'hour'] },
];
export const METRIC_KEYS = Object.keys(METRICS) as ReportMetric[];
const FILTER_KEYS = Object.keys(FILTER_NAMES) as TrafficFilter[];
const CHARTS = ['none', 'bars', 'share', 'line'] as const satisfies ReportConfig['chart'][];

const TIMES: Dimension[] = ['day', 'weekday', 'hour'];
/** Rows that stand in the order of time. */
export const isTime = (by: Dimension) => TIMES.includes(by);
const SUMS: ReportMetric[] = ['sessions', 'views', 'orders', 'revenue'];
/** Do the rows add up to the total? A visit opens several pages, and a visitor can come from several sources. */
export const addsUp = (by: Dimension, metric: ReportMetric) => (isOfViews(by) ? metric === 'views' : SUMS.includes(metric));

export const START: ReportConfig = { by: 'source', then: null, metrics: ['sessions', 'visitors', 'bounce_rate', 'orders', 'conversion_rate'], filters: {}, sort: 'sessions', period: '30d', chart: 'bars' };

const isPreset = (period: ReportConfig['period']): period is PresetKey => PRESETS.some((preset) => preset.key === period);
const isRange = (period: unknown): period is DateRange => {
  const isDay = (day: unknown) => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day);
  const { from, to } = (period ?? {}) as Partial<DateRange>;
  return isDay(from) && isDay(to) && from! <= to!;
};
export const rangeOf = ({ period }: ReportConfig): DateRange => (typeof period === 'object' ? countedOf(period) : presetRange(isPreset(period) ? period : '30d'));

/** Anything that looks like a report, from an address or an older version of the panel, as one that works. */
export function repaired(config: Partial<Record<keyof ReportConfig, unknown>>): ReportConfig {
  const isDimension = (value: unknown): value is Dimension => typeof value === 'string' && Object.hasOwn(DIMENSIONS, value);
  const by = isDimension(config.by) ? config.by : START.by;
  const wanted = Array.isArray(config.metrics) ? METRIC_KEYS.filter((key) => (config.metrics as unknown[]).includes(key)) : [];
  const metrics = (wanted.length ? (config.metrics as ReportMetric[]).filter((key, i, all) => wanted.includes(key) && all.indexOf(key) === i) : START.metrics);
  const filters = (config.filters ?? {}) as ReportConfig['filters'];
  return {
    by,
    then: isDimension(config.then) && config.then !== by ? config.then : null,
    metrics,
    filters: Object.fromEntries(FILTER_KEYS.flatMap((name) => (filters[name] ? [[name, filters[name]]] : []))),
    sort: metrics.includes(config.sort as ReportMetric) ? (config.sort as ReportMetric) : metrics[0]!,
    period: isRange(config.period) ? { from: config.period.from, to: config.period.to } : isPreset(config.period as string) ? (config.period as PresetKey) : START.period,
    chart: CHARTS.find((chart) => chart === config.chart) ?? START.chart,
  };
}

/** The report as part of an address: the same link always shows the same report. */
export function toParams(config: ReportConfig, id?: number | null): URLSearchParams {
  const { by, then, metrics, filters, sort, period, chart } = config;
  const params = new URLSearchParams({ by });
  if (then) params.set('then', then);
  params.set('show', metrics.join('.'));
  params.set('sort', sort);
  params.set('chart', chart);
  if (typeof period === 'object') {
    params.set('from', period.from);
    params.set('to', period.to);
  } else params.set('period', period);
  for (const name of FILTER_KEYS) if (filters[name]) params.set(name, filters[name]);
  if (id) params.set('report', String(id));
  return params;
}

/** null = no report in the address. */
export function fromParams(params: URLSearchParams): ReportConfig | null {
  if (!params.get('by')) return null;
  const range = { from: params.get('from'), to: params.get('to') };
  return repaired({
    by: params.get('by'),
    then: params.get('then'),
    metrics: params.get('show')?.split('.'),
    filters: Object.fromEntries(FILTER_KEYS.map((name) => [name, params.get(name)])),
    sort: params.get('sort'),
    period: isRange(range) ? range : params.get('period'),
    chart: params.get('chart'),
  });
}

export const isSame = (a: ReportConfig, b: ReportConfig) => toParams(a).toString() === toParams(b).toString();

/** Address of a report; with `traffic` for the period and the filters of the page that leads there. */
export function reportHref(config: Partial<ReportConfig>, traffic?: Traffic, id?: number): string {
  const shared = traffic && { filters: traffic.filters, period: traffic.preset ?? traffic.range };
  return `/admin/analytics/reports?${toParams(repaired({ ...START, ...shared, ...config }), id)}`;
}

export const periodText = (config: ReportConfig) => PRESETS.find(({ key }) => key === config.period)?.label ?? rangeText(rangeOf(config));

/** "Source, then device" */
export const splitText = ({ by, then }: ReportConfig) => DIMENSIONS[by] + (then ? `, then ${DIMENSIONS[then].toLowerCase()}` : '');
