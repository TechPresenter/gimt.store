'use client';

import { LayoutGrid, Tag } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { rangeText, type DateRange } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import { inrCompact } from '@/lib/format';
import { toQuery } from '@/lib/query';
import type { DashboardData } from '@/types/admin';
import { ChartCard } from '../kit/chart-card';
import { DonutChart } from '../kit/charts';

export function TopCategories({ range, data }: { range: DateRange; data: DashboardData }) {
  const { can } = useAdmin();
  const total = data.top_categories.reduce((sum, category) => sum + category.revenue, 0);
  return (
    <ChartCard title="Top categories" icon={<LayoutGrid />} viewAll={can('reports') ? `/admin/reports/sales${toQuery({ ...range })}` : undefined}>
      {total > 0 ? (
        <DonutChart label={`Share of sales by category, ${rangeText(range)}`} slices={data.top_categories.map((category) => ({ name: category.name, value: category.revenue, percent: category.percent }))} center={inrCompact(total)} centerNote="Total sales" />
      ) : (
        <EmptyState compact icon={<Tag />} title="No sales in this period" text="The best categories appear here with the first order." className="py-6!" />
      )}
    </ChartCard>
  );
}
