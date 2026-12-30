'use client';

import { ExternalLink, PackageSearch } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill, TonePill } from '@/components/admin/kit/status-pill';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdmin } from '@/lib/admin/session';
import { STATUS_SETS, statusOptions } from '@/lib/admin/status';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { date, inr, isoDate } from '@/lib/format';
import type { CourierBooking } from '@/types/admin';
import { COMPANIES } from '../../integrations/couriers/state';
import { OrderLink, Stacked } from '../shared';
import { LabelButton } from './label-button';

const partners = Object.entries(COMPANIES).map(([value, { label }]) => ({ value, label }));

export function BookingList() {
  const canOpen = useAdmin().can('orders');
  const list = useAdminList<CourierBooking, { status_counts: Record<string, number> }, 'status' | 'partner'>('/courier-bookings', { filters: ['status', 'partner'] });
  const counts = list.meta?.status_counts;
  // Fourteen states would fill two lines, so only those that occur are offered.
  const states = statusOptions('courier').filter(({ value }) => counts?.[value] || list.filters.status === value);

  const columns: AdminColumn<CourierBooking>[] = [
    { key: 'order', header: 'Order', phone: 'title', cell: (b) => <Stacked note={[b.customer_name, b.city].filter(Boolean).join(', ')}>{canOpen ? <OrderLink number={b.order_number} id={b.order_id} /> : <span className="font-semibold">#{b.order_number}</span>}</Stacked> },
    {
      key: 'parcel',
      header: 'Parcel',
      cell: (b) => (
        <Stacked note={[...new Set([b.courier_name, b.partner_label])].filter(Boolean).join(', ')}>
          {b.awb && b.tracking_url ? (
            <a href={b.tracking_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium hover:text-brand-700 hover:underline">
              {b.awb} <ExternalLink size={13} aria-hidden className="text-ink-500" />
            </a>
          ) : (
            (b.awb ?? <span className="text-ink-500">No number</span>)
          )}
        </Stacked>
      ),
    },
    { key: 'news', header: 'News', from: 'xl', cell: (b) => (b.problem ? <span className="font-medium text-rose">{b.problem}</span> : (b.last_text ?? '–')) },
    { key: 'booked', header: 'Booked', className: 'whitespace-nowrap', cell: (b) => <Stacked note={b.pickup_at && `pickup ${date(b.pickup_at)}`}>{date(b.booked_at ?? b.created_at)}</Stacked> },
    { key: 'price', header: 'Price', align: 'right', cell: (b) => <Stacked note={b.cod_amount > 0 && `collects ${inr(b.cod_amount)}`}>{b.charge === null ? '–' : inr(b.charge)}</Stacked> },
    {
      key: 'status',
      header: 'Status',
      phone: 'aside',
      cell: (b) => (
        <span className="flex flex-wrap gap-1.5 max-md:justify-end">
          <StatusPill set="courier" value={b.status} />
          {b.is_test && <TonePill tone="amber">Test</TonePill>}
        </span>
      ),
    },
  ];
  // The label belongs to the order.
  if (canOpen) columns.push({ key: 'actions', header: '', align: 'right', cell: (b) => <LabelButton booking={b} /> });

  return (
    <>
      <PageHeader title="Courier bookings" />
      <Card flush>
        <FilterTabs
          list={list}
          name="status"
          label="Status"
          tabs={[{ value: '', label: 'All', count: counts?.all }, { value: 'open', label: 'Open', count: counts?.open }, { value: 'attention', label: 'Needs attention', count: counts?.attention }, ...states.map((state) => ({ ...state, count: counts?.[state.value] }))]}
        />
        <FilterBar list={list} search="Search by order, tracking number or name" filters={[{ name: 'partner', label: 'Shipping partner', all: 'All partners', options: partners }]}>
          <ExportButton<CourierBooking>
            name="courier-bookings"
            list={list}
            columns={[['Order', (b) => b.order_number], ['Customer', (b) => b.customer_name], ['City', (b) => b.city], ['Partner', (b) => b.partner_label], ['Courier', (b) => b.courier_name], ['Tracking number', (b) => b.awb], ['Status', (b) => STATUS_SETS.courier[b.status].label], ['Price', (b) => b.charge], ['Cash to collect', (b) => b.cod_amount], ['Weight in g', (b) => b.weight_grams], ['Booked', (b) => b.booked_at && isoDate(b.booked_at)]]}
          />
        </FilterBar>
        <DataTable caption="Courier bookings" columns={columns} list={list} rowKey={(b) => b.id} empty={<EmptyState compact icon={<PackageSearch />} title="No bookings yet" text="Open an order that is being processed or packed and book a courier." />} />
      </Card>
    </>
  );
}
