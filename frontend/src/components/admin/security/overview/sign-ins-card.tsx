import { ChartColumn } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { EmptyState } from '@/components/ui/empty-state';
import { shortDate } from '@/lib/admin/dates';
import type { SecurityOverview } from '@/types/security';

const SERIES = [
  { key: 'signed_in', label: 'Signed in', color: 'var(--chart-1)' },
  { key: 'failed', label: 'Failed', color: 'var(--chart-7)' },
];

export function SignInsCard({ days }: { days: SecurityOverview['days'] }) {
  const points = days.map(({ date, signed_in, failed }) => {
    const title = shortDate(date);
    return { label: title.split(',')[0] ?? title, title, values: { signed_in, failed } };
  });
  return (
    <ChartCard title="Sign-ins, 14 days" icon={<ChartColumn />} viewAll="/admin/security/history">
      {days.some((day) => day.signed_in || day.failed) ? (
        <TrendChart kind="bar" label="Sign-ins of the last 14 days" series={SERIES} data={points} className="max-h-[36rem]" />
      ) : (
        <EmptyState compact icon={<ChartColumn />} title="No sign-ins yet" text="Good and failed sign-ins of each day appear here." />
      )}
    </ChartCard>
  );
}
