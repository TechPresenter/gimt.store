import { number } from '@/lib/format';
import { TrendChart } from '../kit/trend-chart';

interface LinePoint {
  /** Below the axis: "20 Dec" */
  label: string;
  /** In the tooltip: "20 Dec 2026" */
  title: string;
  values: (number | null)[];
}

interface LineChartProps {
  /** Accessible name. */
  label: string;
  /** One name per value of a point. The first line is the main one, the second the comparison. */
  lines: [main: string, compare?: string];
  data: LinePoint[];
  format?: (value: number) => string;
  /** Fixed ends of the axis, e.g. 0 to 100 for a score. */
  range?: [number, number];
  /** 1 at the top, for positions in search results. */
  reversed?: boolean;
  className?: string;
}

/** Development of one number over time, optionally with the period before. */
export const LineChart = ({ lines: [main, compare], data, format = number, ...props }: LineChartProps) => (
  <TrendChart
    {...props}
    series={[{ key: 'main', label: main }]}
    data={data.map(({ label, title, values }) => ({ label, title, values: { main: values[0] ?? null }, before: { main: values[1] ?? null } }))}
    compareLabel={compare}
    format={format}
    whole={format === number}
  />
);
