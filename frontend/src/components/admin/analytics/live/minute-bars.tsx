import { TrendChart } from '@/components/admin/kit/trend-chart';

/** Pages opened in each of the last 30 minutes; the running minute is the last bar. */
export const MinuteBars = ({ minutes, className }: { minutes: number[]; className?: string }) => (
  <TrendChart
    label="Pages opened per minute in the last 30 minutes"
    kind="bar"
    across="Minute"
    series={[{ key: 'views', label: 'Pages opened' }]}
    data={minutes.map((views, i) => {
      const ago = minutes.length - 1 - i;
      return { label: ago ? `−${ago} min` : 'Now', title: ago === 0 ? 'This minute' : ago === 1 ? '1 minute ago' : `${ago} minutes ago`, values: { views } };
    })}
    className={className}
  />
);
