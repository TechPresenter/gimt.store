'use client';

import { IndianRupee, Landmark, ReceiptIndianRupee, ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DonutChart } from '@/components/admin/kit/charts';
import { RankList } from '@/components/admin/kit/rank-list';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { TrendChart } from '@/components/admin/kit/trend-chart';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdmin } from '@/lib/admin/session';
import { cn } from '@/lib/cn';
import { inr, inrCompact, number, percent, plural } from '@/lib/format';
import type { SalesReport as Report } from '@/types/admin';
import { salesPoints } from './buckets';
import { ReportPage, type ReportView } from './report-page';

const METHOD: Record<string, string> = { cashfree: 'Paid online', cod: 'Cash on delivery' };
const VIEWS = [{ value: 'revenue', label: 'Revenue' }, { value: 'orders', label: 'Orders' }] as const;
const TOP = 10;

type Product = Report['by_product'][number];

export function SalesReport() {
  return (
    <ReportPage<Report> title="Sales report" path="/reports/sales" file="sales" exportLabel="Export orders">
      {(view) => (view.data.summary.orders ? <Sales {...view} /> : <NoSales />)}
    </ReportPage>
  );
}

const NoSales = () => (
  <ChartCard title="Sales">
    <EmptyState compact icon={<ShoppingCart />} title="No sales in this period" text="Choose a longer period with the date control above." />
  </ChartCard>
);

function Sales({ data, range }: ReportView<Report>) {
  const { can } = useAdmin();
  const { summary } = data;
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('revenue');
  const { step, points } = salesPoints(data.by_day);
  const csv = (section: string, about: string) => <ExportButton size="sm" label="CSV" about={about} name={`sales-${section.replace('by_', 'by-')}`} path="/reports/sales" query={{ ...range, format: 'csv', section }} />;
  const share = (revenue: number, all: { revenue: number }[]) => Math.round((revenue / Math.max(1, all.reduce((sum, row) => sum + row.revenue, 0))) * 100);

  const columns: AdminColumn<Product>[] = [
    {
      key: 'product',
      header: 'Product',
      phone: 'title',
      cell: (p) => (
        <span className="block min-w-0">
          {can('products') ? (
            <Link href={`/admin/products/${p.id}`} className="line-clamp-1 font-medium hover:text-brand-700 hover:underline">
              {p.name}
            </Link>
          ) : (
            <span className="line-clamp-1 font-medium">{p.name}</span>
          )}
          <span className="text-xs text-ink-500">{p.sku}</span>
        </span>
      ),
    },
    { key: 'units', header: 'Units', align: 'right', cell: (p) => number(p.units) },
    { key: 'revenue', header: 'Revenue', align: 'right', cell: (p) => <b className="font-semibold">{inr(p.revenue)}</b> },
    { key: 'profit', header: 'Profit', align: 'right', cell: (p) => (p.profit === null ? <span className="text-ink-500">No cost price</span> : <span className={cn(p.profit < 0 && 'text-rose')}>{inr(p.profit)}</span>) },
  ];

  return (
    <>
      <StatRow tiles>
        <StatCard icon={<IndianRupee />} label="Net sales" value={inr(Math.round(summary.net_sales))} />
        <StatCard icon={<ShoppingCart />} label="Orders" value={number(summary.orders)} note={`${plural(summary.units, 'unit')} sold`} />
        <StatCard icon={<ReceiptIndianRupee />} label="Average order" value={inr(Math.round(summary.average_order))} />
        <StatCard icon={<Landmark />} label="GST in these sales" value={inr(Math.round(summary.tax))} help="Included in the prices" />
      </StatRow>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <ChartCard
          title={`Sales by ${step}`}
          action={
            <div className="flex flex-wrap items-center gap-2.5">
              <ViewSwitch label="Number in the chart" value={view} options={VIEWS} onChange={setView} />
              {csv('by_day', `Sales by ${step}`)}
            </div>
          }
        >
          <TrendChart kind="bar" label={`${view === 'revenue' ? 'Revenue' : 'Orders'} by ${step}`} series={[{ key: view, label: view === 'revenue' ? 'Revenue' : 'Orders' }]} data={points} format={view === 'revenue' ? (value) => inr(Math.round(value)) : number} axisFormat={view === 'revenue' ? inrCompact : undefined} className="min-h-72" />
        </ChartCard>
        <ChartCard title="From gross to net" help="Cancelled orders and orders that were never paid are not counted.">
          <dl className="grid text-sm">
            {(
              [
                ['Products sold', summary.gross_sales],
                ['Coupon discounts', -summary.discounts],
                ['Delivery and cash fees', summary.shipping],
                ['Refunds', -summary.refunds],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 border-b border-line py-3">
                <dt>{label}</dt>
                <dd className={cn('font-medium', value < 0 ? 'text-rose' : 'text-ink-900')}>{inr(value)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-4 py-3 text-base font-bold text-ink-950">
              <dt>Net sales</dt>
              <dd>{inr(summary.net_sales)}</dd>
            </div>
          </dl>
        </ChartCard>
      </div>
      <TopProducts products={data.by_product} total={data.product_count} columns={columns} action={csv('by_product', 'Best-selling products')} />
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <ChartCard title="Categories" action={csv('by_category', 'Categories')}>
          <RankList label="Revenue by category" rows={data.by_category.map((c) => ({ name: c.name, value: Math.round(c.revenue), note: percent(share(c.revenue, data.by_category)) }))} />
        </ChartCard>
        <ChartCard title="States" action={csv('by_state', 'States')} description={data.by_state.length > TOP ? `The top ${TOP} of ${data.by_state.length}` : undefined}>
          <RankList label="Revenue by state" rows={data.by_state.slice(0, TOP).map((s) => ({ name: s.state, value: Math.round(s.revenue), note: plural(s.orders, 'order') }))} />
        </ChartCard>
        <ChartCard title="Payment methods" action={csv('by_payment', 'Payment methods')}>
          <DonutChart label="Revenue by payment method" slices={data.by_payment.map((p) => ({ name: METHOD[p.method] ?? p.method, value: Math.round(p.revenue), percent: share(p.revenue, data.by_payment) }))} center={number(summary.orders)} centerNote="orders" />
        </ChartCard>
      </div>
    </>
  );
}

function TopProducts({ products, total, columns, action }: { products: Product[]; total: number; columns: AdminColumn<Product>[]; action: React.ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <ChartCard title="Best-selling products" help="Profit = revenue without GST minus the cost price" action={action} flush>
      <DataTable caption="Products by revenue" columns={columns} rows={all ? products : products.slice(0, TOP)} rowKey={(p) => p.id} />
      {products.length > TOP && (
        <div className="border-t border-line p-3 text-center">
          {all && total > products.length && <p className="text-[13px] text-ink-500">These are the top {products.length} of {number(total)} products sold. The CSV file has all of them.</p>}
          <Button variant="ghost" size="sm" onClick={() => setAll(!all)}>
            {all ? `Show the top ${TOP} only` : total > products.length ? `Show the top ${products.length} of ${number(total)}` : `Show all ${products.length}`}
          </Button>
        </div>
      )}
    </ChartCard>
  );
}
