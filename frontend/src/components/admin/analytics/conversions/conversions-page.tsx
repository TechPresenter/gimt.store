'use client';

import { Filter, PackageSearch, Target } from 'lucide-react';
import Link from 'next/link';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { Delta } from '@/components/admin/kit/delta';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { inr, number, percent } from '@/lib/format';
import type { AnalyticsConversions } from '@/types/analytics';
import { AnalyticsPage, ReportView } from '../shared/frame';
import { MetricChart } from '../shared/metric-chart';
import { GOALS, METRICS, show } from '../shared/names';
import { changeOf, useReport, type Traffic } from '../shared/use-traffic';
import { BestCard } from './best-card';
import { FunnelCard } from './funnel-card';

export const ConversionsPage = () => (
  <AnalyticsPage title="Conversions">
    {(traffic) => <Conversions traffic={traffic} />}
  </AnalyticsPage>
);

const rate = (value: number | null) => (value === null ? '–' : percent(value, 1));

function Conversions({ traffic }: { traffic: Traffic }) {
  const report = useReport<AnalyticsConversions>('conversions', traffic.query);
  return (
    <ReportView of={report} from={traffic.range.from}>
      {({ totals, before, funnel, goals, series, channels, devices, landings, missed }) => (
        <>
          <MetricChart
            traffic={traffic}
            metrics={['orders', 'revenue', 'sessions']}
            totals={{ orders: totals.orders, revenue: totals.revenue, sessions: funnel[0]?.sessions ?? 0 }}
            // Without a rate the visits before are not known completely.
            before={{ orders: before.orders, revenue: before.revenue, sessions: before.conversion_rate === null ? 0 : series.reduce((all, point) => all + (point.before?.sessions ?? 0), 0) }}
            series={series}
            facts={[
              { label: METRICS.conversion_rate.label, value: show('conversion_rate', totals.conversion_rate), change: changeOf(totals.conversion_rate, before.conversion_rate), help: METRICS.conversion_rate.text },
              { label: 'Average order', value: totals.average_order === null ? '–' : inr(Math.round(totals.average_order)), change: changeOf(totals.average_order, before.average_order), help: 'Revenue divided by the number of orders.' },
              { label: 'Visits with a cart', value: rate(totals.cart_rate), change: changeOf(totals.cart_rate, before.cart_rate), help: 'Visits in which something was put into the cart, out of a hundred.' },
              { label: 'Abandoned carts', value: rate(totals.abandoned_rate), change: changeOf(totals.abandoned_rate, before.abandoned_rate), inverse: true, help: 'Visits that put something into the cart but did not order, out of a hundred visits with a cart. Some of these people come back later.' },
            ]}
          />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <FunnelCard steps={funnel} />
            <Goals rows={goals} />
          </div>
          <BestCard channels={channels} devices={devices} landings={landings} traffic={traffic} />
          <Missed rows={missed} />
        </>
      )}
    </ReportView>
  );
}

type Goal = AnalyticsConversions['goals'][number];
const GOAL_COLUMNS: AdminColumn<Goal>[] = [
  {
    key: 'name',
    header: 'Goal',
    phone: 'title',
    cell: ({ name }) => {
      const { Icon, label } = GOALS[name];
      return (
        <span className="flex items-center gap-2.5 font-medium">
          <Icon size={17} aria-hidden className="shrink-0 text-ink-600" /> {label}
        </span>
      );
    },
  },
  { key: 'count', header: 'Times', align: 'right', className: 'tabular-nums', cell: (row) => number(row.count) },
  {
    key: 'sessions',
    header: 'Visits',
    align: 'right',
    phone: 'aside',
    className: 'tabular-nums',
    cell: (row) => (
      <span className="inline-flex items-center gap-2">
        {row.change !== null && <Delta plain value={row.change} />}
        <b className="font-semibold text-ink-950">{number(row.sessions)}</b>
      </span>
    ),
  },
  { key: 'rate', header: 'Of all visits', align: 'right', className: 'tabular-nums', cell: (row) => rate(row.rate) },
];

const Goals = ({ rows }: { rows: Goal[] }) => (
  <ChartCard title="Goals" help="The shop notices these by itself; nothing has to be set up. A visit can reach a goal several times." icon={<Target />} flush>
    <DataTable caption="Goals" columns={GOAL_COLUMNS} rows={rows} rowKey={(row) => row.name} empty={<EmptyState compact icon={<Target />} title="No goal was reached" text="Looking at a product, a search, an enquiry or an order appear here as soon as somebody does it." />} />
  </ChartCard>
);

type Product = AnalyticsConversions['missed'][number];

/** Products that many look at and few buy: price, pictures, description or stock keep people from buying. */
function Missed({ rows }: { rows: Product[] }) {
  const columns: AdminColumn<Product>[] = [
    {
      key: 'name',
      header: 'Product',
      phone: 'title',
      className: 'max-w-md',
      cell: (row) => (
        <Link href={`/admin/products/${row.product_id}`} className="flex min-w-0 items-center gap-3 font-medium hover:text-brand-700">
          <MediaImage src={row.image} alt="" width={40} height={40} className="size-10 shrink-0 rounded-lg border border-line bg-white object-contain" />
          <span className="line-clamp-2">{row.name}</span>
        </Link>
      ),
    },
    { key: 'views', header: 'Looked at', align: 'right', className: 'tabular-nums', cell: (row) => number(row.views) },
    { key: 'carts', header: 'In the cart', align: 'right', className: 'tabular-nums', cell: (row) => number(row.carts) },
    { key: 'orders', header: 'Ordered', align: 'right', className: 'tabular-nums', cell: (row) => number(row.orders) },
    { key: 'rate', header: 'Buyers', align: 'right', phone: 'aside', className: 'tabular-nums', cell: (row) => <b className="font-semibold text-ink-950">{percent(row.rate, 1)}</b> },
  ];
  return (
    <ChartCard
      title="Looked at often, bought seldom"
      help="“Buyers” is the share of the visits with this product that ended with an order of it."
      icon={<PackageSearch />}
      flush
      className="scroll-mt-24"
    >
      <div id="missed" className="scroll-mt-32">
        <DataTable caption="Products that are looked at often and bought seldom" columns={columns} rows={rows} rowKey={(row) => row.product_id} empty={<EmptyState compact icon={<Filter />} title="No such products" text="Products appear here when many people open them and hardly anybody buys them." />} />
      </div>
    </ChartCard>
  );
}
