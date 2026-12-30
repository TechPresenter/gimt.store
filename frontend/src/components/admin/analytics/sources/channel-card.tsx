'use client';

import { SearchX, Split } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { Delta } from '@/components/admin/kit/delta';
import { EmptyState } from '@/components/ui/empty-state';
import { number, percent } from '@/lib/format';
import type { Channel, TrafficRow } from '@/types/analytics';
import { CHANNELS, METRICS, show } from '../shared/names';
import { remember } from '../shared/toolbar';
import type { Traffic } from '../shared/use-traffic';

/** The channels side by side: how much each one brings, and how often its visitors buy. */
export function ChannelCard({ rows, traffic }: { rows: TrafficRow[]; traffic: Traffic }) {
  const silent = traffic.filters.channel ? [] : (Object.keys(CHANNELS) as Channel[]).filter((channel) => !rows.some((row) => row.key === channel));
  const columns: AdminColumn<TrafficRow>[] = [
    {
      key: 'channel',
      header: 'Channel',
      phone: 'title',
      cell: (row) => {
        const { Icon, text } = CHANNELS[row.key as Channel];
        return (
          <button
            type="button"
            title={`Show only: ${row.label}`}
            onClick={() => {
              remember('channel', row);
              traffic.setFilter('channel', row.key);
            }}
            className="group flex items-start gap-3 text-left"
          >
            <span aria-hidden className="mt-0.5 flex size-8.5 shrink-0 items-center justify-center rounded-[10px] bg-tile-7 text-ink-600 group-hover:bg-brand-50 group-hover:text-brand-700">
              <Icon size={17} />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold text-ink-950 group-hover:text-brand-700">{row.label}</span>
              <span className="block max-w-sm text-[12.5px] leading-snug text-ink-600">{text}</span>
            </span>
          </button>
        );
      },
    },
    {
      key: 'share',
      header: 'Share of visits',
      className: 'md:w-52',
      cell: (row) => (
        <span className="flex items-center gap-2.5">
          <span aria-hidden className="h-2 min-w-16 flex-1 overflow-hidden rounded-full bg-track">
            <span className="block h-full rounded-full bg-(--chart-1)" style={{ width: `${row.share}%` }} />
          </span>
          <span className="w-12 text-right tabular-nums">{percent(row.share, 1)}</span>
        </span>
      ),
    },
    {
      key: 'sessions',
      header: METRICS.sessions.label,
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
    { key: 'orders', header: METRICS.orders.label, align: 'right', className: 'tabular-nums', cell: (row) => number(row.orders) },
    { key: 'conversion_rate', header: METRICS.conversion_rate.label, align: 'right', className: 'tabular-nums', cell: (row) => show('conversion_rate', row.conversion_rate) },
    { key: 'revenue', header: METRICS.revenue.label, align: 'right', className: 'tabular-nums', cell: (row) => show('revenue', row.revenue) },
  ];
  return (
    <ChartCard
      title="Channels"
      icon={<Split />}
      help="Ways into the shop. A click on one shows only its visits on all pages."
      flush
      footer={rows.length > 0 && silent.length > 0 ? `No visits in this period: ${silent.map((channel) => CHANNELS[channel].label).join(', ')}.` : undefined}
    >
      <div className="border-t border-line">
        <DataTable caption="Visits by channel" columns={columns} rows={rows} rowKey={(row) => row.key} empty={<EmptyState compact icon={<SearchX />} title="No visits in this period" text="Choose a longer period, or remove a filter." />} />
      </div>
    </ChartCard>
  );
}
