'use client';

import { ExternalLink, Truck } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { today } from '@/lib/admin/dates';
import { statusOptions } from '@/lib/admin/status';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { cn } from '@/lib/cn';
import { date, isoDate } from '@/lib/format';
import type { AdminShipmentRow } from '@/types/admin';
import { trackingUrlOf } from '../couriers';
import { OrderLink, Stacked } from '../shared';
import { ShipmentStatus } from './shipment-status';

const isLate = (s: AdminShipmentRow) => !!s.eta && !['delivered', 'returned'].includes(s.status) && s.eta < today();

export function ShipmentList() {
  const list = useAdminList<AdminShipmentRow, unknown, 'status'>('/shipments', { filters: ['status'] });

  const columns: AdminColumn<AdminShipmentRow>[] = [
    { key: 'order', header: 'Order', phone: 'title', cell: (s) => <Stacked note={[s.customer_name, s.city].filter(Boolean).join(', ')}><OrderLink number={s.order_number} id={s.order_id} /></Stacked> },
    {
      key: 'parcel',
      header: 'Parcel',
      cell: (s) => {
        const url = s.tracking_url ?? trackingUrlOf(s.courier, s.tracking_number);
        return (
          <Stacked note={s.courier}>
            {url ? (
              <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium hover:text-brand-700 hover:underline">
                {s.tracking_number} <ExternalLink size={13} aria-hidden className="text-ink-500" />
              </a>
            ) : (
              s.tracking_number
            )}
          </Stacked>
        );
      },
    },
    { key: 'shipped', header: 'Shipped', from: 'lg', className: 'whitespace-nowrap', cell: (s) => (s.shipped_at ? date(s.shipped_at) : '–') },
    { key: 'eta', header: 'Expected', className: 'whitespace-nowrap', cell: (s) => (s.eta ? <Stacked note={isLate(s) && <span className="font-medium text-rose">Late</span>}><span className={cn(isLate(s) && 'text-rose')}>{date(s.eta)}</span></Stacked> : <span className="text-ink-500">Not known</span>) },
    { key: 'delivered', header: 'Delivered', from: 'lg', className: 'whitespace-nowrap', cell: (s) => (s.delivered_at ? date(s.delivered_at) : '–') },
    { key: 'status', header: 'Status', phone: 'aside', className: 'whitespace-nowrap', cell: (s) => <ShipmentStatus shipment={s} cod={null} onDone={list.reload} /> },
  ];

  return (
    <>
      <PageHeader title="Shipments" />
      <Card flush>
        <FilterTabs list={list} name="status" label="Status" tabs={[{ value: '', label: 'All' }, ...statusOptions('shipment').filter((option) => option.value !== 'packed')]} />
        <FilterBar list={list} search="Search by order, tracking number or courier">
          <ExportButton<AdminShipmentRow>
            name="shipments"
            list={list}
            columns={[['Order', (s) => s.order_number], ['Customer', (s) => s.customer_name], ['City', (s) => s.city], ['Courier', (s) => s.courier], ['Tracking number', (s) => s.tracking_number], ['Status', (s) => s.status], ['Shipped', (s) => s.shipped_at && isoDate(new Date(s.shipped_at))], ['Expected', (s) => s.eta], ['Delivered', (s) => s.delivered_at && isoDate(new Date(s.delivered_at))]]}
          />
        </FilterBar>
        <DataTable caption="Shipments" columns={columns} list={list} rowKey={(s) => s.id} empty={<EmptyState compact icon={<Truck />} title="No parcels yet" text="Open a packed order and book a courier or add the tracking number." />} />
      </Card>
    </>
  );
}
