'use client';

import { IndianRupee, ReceiptIndianRupee, ShoppingCart, UsersRound } from 'lucide-react';
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { presetOf, type DateRange } from '@/lib/admin/dates';
import { useLook } from '@/lib/admin/look/context';
import { dashboardRows, rowColumns } from '@/lib/admin/look/dashboard';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { usePeriod } from '@/lib/admin/use-period';
import { cn } from '@/lib/cn';
import { inr, number } from '@/lib/format';
import type { DashboardData } from '@/types/admin';
import { DatePills } from '../kit/date-range-picker';
import { StatCard, StatRow } from '../kit/stat-card';
import { ErrorState } from '../kit/states';
import { BestSellers, InventoryStatus, RecentOrders } from './lists';
import { hasQuickActions, QuickActions } from './quick-actions';
import { SalesOverview } from './sales-overview';
import { SeoCard } from './seo';
import { hasTodo, Todo } from './todo';
import { TopCategories } from './top-categories';
import { TrafficCard } from './traffic';

const lengthOf = ({ from, to }: DateRange) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

/** "vs the 30 days before": the tiles compare with the period of the same length just before. */
function comparison({ from, to }: DateRange): string {
  const days = lengthOf({ from, to });
  return days === 1 ? (presetOf({ from, to })?.key === 'today' ? 'vs yesterday' : 'vs the day before') : `vs the ${number(days)} days before`;
}

/** Percent between two numbers; null = nothing to compare with. */
const changed = (now: number, before: number) => (before ? ((now - before) / before) * 100 : null);
const average = (revenue: number, orders: number) => (orders ? revenue / orders : 0);

export function Dashboard() {
  const { can } = useAdmin();
  const { look } = useLook();
  const { range, preset, setRange } = usePeriod();
  const { data, error, loading, reload } = useAdminData<DashboardData>('/dashboard', { ...range });

  const numbers = ({ revenue, orders, customers }: DashboardData) => {
    const compare = comparison(range);
    const each = average(revenue.value, orders.value);
    return (
      <StatRow tiles>
        <StatCard label="Revenue" icon={<IndianRupee />} value={inr(Math.round(revenue.value))} change={revenue.change_percent} compare={compare} />
        <StatCard label="Orders" icon={<ShoppingCart />} value={number(orders.value)} change={orders.change_percent} compare={compare} />
        <StatCard label="Average order" icon={<ReceiptIndianRupee />} value={orders.value ? inr(Math.round(each)) : '–'} change={orders.value ? changed(each, average(revenue.previous, orders.previous)) : null} compare={compare} />
        <StatCard label="New customers" icon={<UsersRound />} value={number((customers.spark ?? []).reduce((sum, count) => sum + count, 0))} change={customers.change_percent} compare={compare} />
      </StatRow>
    );
  };

  // Keys as in AdminLook.dashboard; the Super Admin arranges them in the Admin Designer.
  const cards = (data: DashboardData): Record<string, ReactNode> => ({
    numbers: numbers(data),
    sales: <SalesOverview data={data} />,
    todo: <Todo />,
    categories: <TopCategories range={range} data={data} />,
    traffic: <TrafficCard range={range} />,
    seo: <SeoCard />,
    actions: <QuickActions />,
    orders: <RecentOrders orders={data.recent_orders} />,
    best_sellers: <BestSellers products={data.best_sellers} />,
    inventory: <InventoryStatus inventory={data.inventory} />,
  });
  const rows = dashboardRows(look.dashboard, (key) => (key === 'orders' ? can('orders') : key === 'traffic' ? can('analytics') : key === 'seo' ? can('seo') : key === 'actions' ? hasQuickActions(can) : key === 'todo' ? hasTodo(can) : true));

  return (
    <>
      <h1 className="sr-only">Dashboard</h1>
      <DatePills value={range} preset={preset} onChange={setRange} className="mb-4" />
      {error ? (
        <Card>
          <ErrorState message={error.message} onRetry={reload} />
        </Card>
      ) : !data ? (
        <DashboardSkeleton />
      ) : (
        <div aria-busy={loading} className={cn('grid gap-4 transition-opacity', loading && 'opacity-60')}>
          {rows.map((row) => (
            // Three cards stand side by side only where there is room; below, the first one takes a row of its own.
            <div key={row[0]?.key} style={{ '--row': rowColumns(row) } as CSSProperties} className={cn('grid gap-4', row.length > 2 ? 'lg:grid-cols-2 min-[84rem]:grid-cols-(--row) lg:max-[84rem]:*:first:col-span-2' : 'lg:grid-cols-(--row)')}>
              {row.map(({ key }) => (
                <Fragment key={key}>{cards(data)[key]}</Fragment>
              ))}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

const DashboardSkeleton = () => (
  <div role="status" aria-label="Loading the dashboard" className="grid gap-4">
    <Skeleton className="h-19 rounded-panel" />
    <Skeleton className="h-25 rounded-panel" />
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Skeleton className="h-80 rounded-panel" />
      <Skeleton className="h-80 rounded-panel" />
    </div>
  </div>
);
