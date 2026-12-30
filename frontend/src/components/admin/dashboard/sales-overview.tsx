'use client';

import { ChartSpline } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { addDays, rangeText } from '@/lib/admin/dates';
import { inr, inrCompact, number } from '@/lib/format';
import type { DashboardData } from '@/types/admin';
import { ChartCard } from '../kit/chart-card';
import { TrendChart } from '../kit/trend-chart';
import { ViewSwitch } from '../kit/view-switch';

const VIEWS = [{ value: 'revenue', label: 'Revenue' }, { value: 'orders', label: 'Orders' }] as const;

/** Revenue or orders over the period of the page. */
export function SalesOverview({ data: { sales, range } }: { data: DashboardData }) {
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('revenue');
  const label = view === 'revenue' ? 'Revenue' : 'Orders';
  const points = sales.map((point, i) => {
    const next = sales[i + 1];
    return { label: point.label, title: rangeText({ from: point.date, to: next ? addDays(next.date, -1) : range.to }), values: { revenue: point.revenue, orders: point.orders } };
  });
  return (
    <ChartCard title="Sales" icon={<ChartSpline />} action={<ViewSwitch label="Number in the chart" value={view} options={VIEWS} onChange={setView} />}>
      {points.some(({ values }) => values.orders) ? (
        <TrendChart label={`${label}, ${rangeText(range)}`} series={[{ key: view, label }]} data={points} format={view === 'revenue' ? (value) => inr(Math.round(value)) : number} axisFormat={view === 'revenue' ? inrCompact : undefined} />
      ) : (
        <EmptyState compact icon={<ChartSpline />} title="No sales in this period" text="Choose a longer period." />
      )}
    </ChartCard>
  );
}
