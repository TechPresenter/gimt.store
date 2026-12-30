import { TrendChart } from '../../kit/trend-chart';

/** One colour per kind of number, the same on every page; tested for colour-blind readers in this order. */
const COLORS = { purple: 'var(--chart-1)', blue: 'var(--chart-2)', orange: 'var(--color-orange-ink)' } as const;

export interface ChartLine<K extends string> {
  key: K;
  label: string;
  color: keyof typeof COLORS;
}

export type ChartPoint<K extends string> = Record<K, number> & { /** Below the axis: "Dec 20" */ label: string; /** In the tooltip */ title: string };

interface MailChartProps<K extends string> {
  /** Accessible name. */
  label: string;
  lines: ChartLine<K>[];
  data: ChartPoint<K>[];
  className?: string;
}

/** Counts over time, on one axis. */
export const MailChart = <K extends string>({ lines, data, ...props }: MailChartProps<K>) => (
  <TrendChart {...props} series={lines.map(({ key, label, color }) => ({ key, label, color: COLORS[color] }))} data={data.map((point) => ({ label: point.label, title: point.title, values: point }))} />
);
