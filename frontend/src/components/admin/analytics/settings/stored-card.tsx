import { Database } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { date, number } from '@/lib/format';
import type { AnalyticsSettings } from '@/types/analytics';

export const StoredCard = ({ stored: { visits, views, since } }: Pick<AnalyticsSettings, 'stored'>) => (
  <ChartCard title="Stored on your server" icon={<Database />} footer={since ? `Counted since ${date(since)}` : 'Nothing has been counted yet'}>
    <dl className="grid grid-cols-2 gap-4">
      {[
        ['Single visits', visits],
        ['Opened pages', views],
      ].map(([label, value]) => (
        <div key={label}>
          <dt className="text-[13px] text-ink-600">{label}</dt>
          <dd className="mt-0.5 font-body text-2xl font-semibold text-ink-950">{number(Number(value))}</dd>
        </div>
      ))}
    </dl>
  </ChartCard>
);
