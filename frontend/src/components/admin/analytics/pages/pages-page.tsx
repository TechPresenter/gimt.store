'use client';

import { Files, LogIn, LogOut, Package, Shapes } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import type { AnalyticsState, Dimension, ReportMetric } from '@/types/analytics';
import { AnalyticsPage, CountingNote } from '../shared/frame';
import { TrafficTable } from '../shared/traffic-table';
import { usePart } from '../shared/use-part';
import type { Traffic } from '../shared/use-traffic';

const PARTS = ['page', 'landing', 'exit', 'kind', 'product'] as const satisfies Dimension[];
type Part = (typeof PARTS)[number];

const VIEWS: Record<Part, { tab: string; title: string; text: string; icon: ReactNode; metrics: ReportMetric[] }> = {
  page: { tab: 'All pages', title: 'All pages', text: 'Every page that was opened. Open one to see where its readers come from and where they go.', icon: <Files />, metrics: ['sessions', 'views', 'visitors', 'seconds', 'conversion_rate'] },
  landing: { tab: 'First pages', title: 'Where visits begin', text: 'The first page of a visit. A high bounce rate means that people leave again without looking further.', icon: <LogIn />, metrics: ['sessions', 'bounce_rate', 'views_per_session', 'seconds', 'orders', 'conversion_rate', 'revenue'] },
  exit: { tab: 'Last pages', title: 'Where visits end', text: 'The last page before people left the shop. Normal for a finished order, worth a look for the cart and the checkout.', icon: <LogOut />, metrics: ['sessions', 'visitors', 'views_per_session', 'seconds', 'orders'] },
  kind: { tab: 'Kinds', title: 'Kinds of pages', text: 'Products, categories, search, articles and the other parts of the shop compared.', icon: <Shapes />, metrics: ['sessions', 'views', 'visitors', 'seconds', 'conversion_rate'] },
  product: { tab: 'Products', title: 'Products', text: 'Which products people look at, and how often a visit to one ends with an order.', icon: <Package />, metrics: ['sessions', 'views', 'visitors', 'orders', 'conversion_rate', 'revenue'] },
};

export const PagesPage = () => (
  <AnalyticsPage title="Pages">
    {(traffic) => <Pages traffic={traffic} />}
  </AnalyticsPage>
);

function Pages({ traffic }: { traffic: Traffic }) {
  const [part, setPart] = usePart(PARTS);
  const [state, setState] = useState<AnalyticsState | null>(null);
  const { title, text, icon, metrics } = VIEWS[part];
  return (
    <>
      {state && <CountingNote state={state} from={traffic.range.from} />}
      <ChartCard title={title} icon={icon} help={text} flush action={<ViewSwitch label="List of pages" value={part} onChange={setPart} options={PARTS.map((value) => ({ value, label: VIEWS[value].tab }))} />}>
        <div className="border-t border-line">
          <TrafficTable key={part} traffic={traffic} by={part} metrics={metrics} onState={setState} />
        </div>
      </ChartCard>
    </>
  );
}
