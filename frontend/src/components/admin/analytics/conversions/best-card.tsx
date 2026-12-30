'use client';

import { SearchX, Trophy } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { EmptyState } from '@/components/ui/empty-state';
import type { TrafficRow } from '@/types/analytics';
import { DIMENSIONS, METRICS, show } from '../shared/names';
import { RowName } from '../shared/traffic-table';
import type { Traffic } from '../shared/use-traffic';

const VIEWS = [
  { value: 'channel', label: 'Channels' },
  { value: 'device', label: 'Devices' },
  { value: 'landing', label: 'First pages' },
] as const;
type View = (typeof VIEWS)[number]['value'];

/** One order in three visits is luck, not a rate. */
const FEW = 30;
const isSmall = (row: TrafficRow) => row.sessions < FEW;

/** What brings buyers: best conversion rate first, and rows with too few visits for a rate at the end. */
export function BestCard({ channels, devices, landings, traffic }: { channels: TrafficRow[]; devices: TrafficRow[]; landings: TrafficRow[]; traffic: Traffic }) {
  const [by, setBy] = useState<View>('channel');
  const rows = [...{ channel: channels, device: devices, landing: landings }[by]].sort((a, b) => Number(isSmall(a)) - Number(isSmall(b)) || (b.conversion_rate ?? 0) - (a.conversion_rate ?? 0) || b.sessions - a.sessions);
  const top = Math.max(0.01, ...rows.filter((row) => !isSmall(row)).map((row) => row.conversion_rate ?? 0));

  const columns: AdminColumn<TrafficRow>[] = [
    { key: 'name', header: DIMENSIONS[by], phone: 'title', className: 'min-w-48 max-w-md', cell: (row) => <RowName row={row} by={by} traffic={traffic} /> },
    {
      key: 'rate',
      header: METRICS.conversion_rate.label,
      className: 'w-[32%] tabular-nums',
      cell: (row) =>
        isSmall(row) ? (
          <span className="text-[13px] text-ink-500">Too few visits for a rate</span>
        ) : (
          <span className="flex items-center gap-3">
            <b className="w-13 shrink-0 text-right font-semibold text-ink-950">{show('conversion_rate', row.conversion_rate)}</b>
            <span aria-hidden className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-track">
              <span className="block h-full rounded-full" style={{ width: `${((row.conversion_rate ?? 0) / top) * 100}%`, background: 'var(--chart-1)' }} />
            </span>
          </span>
        ),
    },
    ...(['sessions', 'orders', 'revenue'] as const).map((metric): AdminColumn<TrafficRow> => ({
      key: metric,
      header: METRICS[metric].label,
      align: 'right',
      className: 'tabular-nums',
      phone: metric === 'orders' ? 'aside' : undefined,
      cell: (row) => (
        <>
          {show(metric, row[metric])}
          {metric === 'orders' && <span className="md:hidden"> {row.orders === 1 ? 'order' : 'orders'}</span>}
        </>
      ),
    })),
  ];
  return (
    <ChartCard title="What brings buyers" icon={<Trophy />} action={<ViewSwitch label="Split by" value={by} options={VIEWS} onChange={setBy} />} flush>
      <DataTable key={by} caption={`Conversion rate by ${DIMENSIONS[by].toLowerCase()}`} columns={columns} rows={rows} rowKey={(row) => row.key || 'unknown'} empty={<EmptyState compact icon={<SearchX />} title="Nothing in this period" text="Choose a longer period, or remove a filter." />} />
    </ChartCard>
  );
}
