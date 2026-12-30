'use client';

import { School } from 'lucide-react';
import Link from 'next/link';
import { QUOTE_KINDS } from './names';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatusPill } from '@/components/admin/kit/status-pill';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { today } from '@/lib/admin/dates';
import { STATUS_SETS, statusOptions } from '@/lib/admin/status';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { cn } from '@/lib/cn';
import { date, inr, number } from '@/lib/format';
import type { AdminQuote } from '@/types/admin';
import { linkClass, Stacked } from '../shared';

const isOpen = (quote: AdminQuote) => ['new', 'reviewing', 'quoted', 'accepted'].includes(quote.status);

const COLUMNS: AdminColumn<AdminQuote>[] = [
  {
    key: 'institution',
    header: 'Institution',
    phone: 'title',
    cell: (q) => (
      <Stacked note={`${q.quote_number} · ${q.contact_name}`}>
        <Link href={`/admin/bulk-orders/${q.id}`} className={linkClass}>
          {q.institution_name}
        </Link>
      </Stacked>
    ),
  },
  { key: 'kind', header: 'Request', cell: (q) => QUOTE_KINDS[q.kind] },
  { key: 'city', header: 'City', from: 'xl', cell: (q) => q.city },
  { key: 'size', header: 'Size', from: 'lg', align: 'right', cell: (q) => <Stacked note={q.budget !== null && `Budget ${inr(q.budget)}`}>{q.estimated_qty !== null ? `${number(q.estimated_qty)} units` : '–'}</Stacked> },
  { key: 'needed', header: 'Needed by', className: 'whitespace-nowrap', cell: (q) => (q.needed_by ? <span className={cn(isOpen(q) && q.needed_by < today() && 'font-semibold text-rose')}>{date(q.needed_by)}</span> : <span className="text-ink-500">Open</span>) },
  { key: 'quoted', header: 'Quotation', align: 'right', cell: (q) => (q.quoted_amount !== null ? <b className="font-semibold">{inr(q.quoted_amount)}</b> : <span className="text-ink-500">Not sent</span>) },
  { key: 'date', header: 'Received', from: 'lg', className: 'whitespace-nowrap', cell: (q) => date(q.created_at) },
  { key: 'status', header: 'Status', phone: 'aside', cell: (q) => <StatusPill set="quote" value={q.status} /> },
];

export function QuoteList() {
  const list = useAdminList<AdminQuote, unknown, 'status' | 'kind'>('/bulk-quotes', { filters: ['status', 'kind'], defaults: { sort: 'newest' } });
  return (
    <>
      <PageHeader title="Bulk orders" />
      <Card flush>
        <FilterTabs list={list} name="status" label="Status" tabs={[{ value: '', label: 'All' }, ...statusOptions('quote')]} />
        <FilterBar list={list} search="Search by institution, person, city or number" filters={[{ name: 'kind', label: 'Kind of request', all: 'All requests', options: Object.entries(QUOTE_KINDS).map(([value, label]) => ({ value, label })) }]}>
          <ExportButton<AdminQuote>
            name="bulk-orders"
            list={list}
            columns={[['Number', (q) => q.quote_number], ['Received', (q) => date(q.created_at)], ['Request', (q) => QUOTE_KINDS[q.kind]], ['Institution', (q) => q.institution_name], ['Type', (q) => q.institution_type], ['Contact', (q) => q.contact_name], ['E-mail', (q) => q.email], ['Phone', (q) => q.phone], ['City', (q) => q.city], ['State', (q) => q.state], ['GSTIN', (q) => q.gstin], ['Units', (q) => q.estimated_qty], ['Budget', (q) => q.budget], ['Quotation', (q) => q.quoted_amount], ['Status', (q) => STATUS_SETS.quote[q.status].label]]}
          />
        </FilterBar>
        <DataTable caption="Bulk orders" columns={COLUMNS} list={list} rowKey={(q) => q.id} empty={<EmptyState compact icon={<School />} title="No enquiries yet" text="Requests from the “Bulk order” page of the store arrive here." />} />
      </Card>
    </>
  );
}
