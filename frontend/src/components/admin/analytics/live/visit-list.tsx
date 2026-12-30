'use client';

import { UserRoundX } from 'lucide-react';
import Link from 'next/link';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/cn';
import { duration, number } from '@/lib/format';
import { toQuery } from '@/lib/query';
import type { FunnelStep, LiveVisit } from '@/types/analytics';
import { CHANNELS, DEVICES, RowIcon } from '../shared/names';

const STEPS: [FunnelStep['key'], string][] = [['visit', 'Looking around'], ['product', 'Saw a product'], ['cart', 'Filled the cart'], ['checkout', 'At the checkout'], ['purchase', 'Ordered']];

const COLUMNS: AdminColumn<LiveVisit>[] = [
  {
    key: 'place',
    header: 'Visitor',
    phone: 'title',
    cell: ({ place, country, device, browser }) => {
      const { label, Icon } = DEVICES[device];
      return (
        <span className="flex min-w-0 items-center gap-2.5 [&_svg]:shrink-0">
          <span className="flex w-5 shrink-0 justify-center text-ink-500 [&_svg]:size-4.25">
            <RowIcon by="country" value={country} />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-medium text-ink-950">{place || 'Place not known'}</span>
            <span className="flex items-center gap-1 text-[12.5px] text-ink-500">
              <Icon size={13} aria-hidden /> {label}, {browser}
            </span>
          </span>
        </span>
      );
    },
  },
  {
    key: 'page',
    header: 'Reads now',
    className: 'md:max-w-80',
    cell: ({ path, title }) => (
      <Link href={`/admin/analytics/pages/detail${toQuery({ page_path: path })}`} className="block min-w-0 hover:text-brand-700">
        <span title={title || path} className="block truncate font-medium">
          {title || path}
        </span>
        {title && <span className="block truncate text-[12.5px] text-ink-500">{path}</span>}
      </Link>
    ),
  },
  {
    key: 'source',
    header: 'Came from',
    cell: ({ source, channel }) => (
      <span className="flex items-center gap-2 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-ink-500">
        <RowIcon by="channel" value={channel} /> {source || CHANNELS[channel].label}
      </span>
    ),
  },
  { key: 'views', header: 'Pages', align: 'right', className: 'tabular-nums', cell: ({ views }) => number(views) },
  { key: 'seconds', header: 'Time', align: 'right', className: 'tabular-nums', cell: ({ seconds }) => duration(seconds) },
  { key: 'step', header: 'Farthest step', cell: ({ step }) => <Step step={step} /> },
];

export const VisitList = ({ visits }: { visits: LiveVisit[] }) => (
  <DataTable
    caption="Visits going on, newest sign of life first"
    columns={COLUMNS}
    rows={visits}
    rowKey={(visit) => visit.id}
    empty={<EmptyState compact icon={<UserRoundX />} title="Nobody is on the website at this moment" text="Every visit appears here while it goes on: the page that is read, where the visitor came from and how far they got." />}
  />
);

function Step({ step }: { step: FunnelStep['key'] }) {
  const at = STEPS.findIndex(([key]) => key === step);
  return (
    <span className="inline-block">
      <span className="block text-[13px] leading-tight whitespace-nowrap">{STEPS[at]?.[1]}</span>
      <span aria-hidden className="mt-1.5 flex gap-0.75">
        {STEPS.map(([key], i) => (
          <span key={key} className={cn('h-1.25 w-5 rounded-full', i > at ? 'bg-track' : step === 'purchase' ? 'bg-mint' : 'bg-(--chart-1)')} />
        ))}
      </span>
    </span>
  );
}
