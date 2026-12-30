'use client';

import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { dateTime, plural } from '@/lib/format';
import type { EmailOverview, LoggedMail, LoggedMailDetail } from '@/types/email';
import { MailFrame } from '../builder/frame';
import { ServerNotice } from '../shared/server-notice';

const STATUS = {
  queued: { label: 'Waiting', tone: 'amber' },
  sent: { label: 'Sent', tone: 'mint' },
  failed: { label: 'Failed', tone: 'rose' },
} as const;
const KIND = { shop: 'Shop mail', flow: 'Flow', campaign: 'Campaign' } as const;

const StatusOf = ({ mail }: { mail: LoggedMail }) => <TonePill tone={STATUS[mail.status].tone}>{STATUS[mail.status].label}</TonePill>;
const sourceOf = (mail: LoggedMail) => (mail.source ? `${KIND[mail.kind]}: ${mail.source.name}` : KIND[mail.kind]);
const reactionOf = (mail: LoggedMail) => (mail.clicked_at ? 'Clicked' : mail.opened_at ? 'Opened' : null);

/** Every mail of the shop and what became of it. */
export function LogPage() {
  const list = useAdminList<LoggedMail, unknown, 'status' | 'kind'>('/email/log', { filters: ['status', 'kind'], defaults: { sort: 'newest' } });
  const overview = useAdminData<EmailOverview>('/email/overview').data;
  const maySendAgain = useAdmin().can('settings');
  const [open, setOpen] = useState<LoggedMail | null>(null);

  const columns: AdminColumn<LoggedMail>[] = [
    {
      key: 'mail',
      header: 'E-mail',
      phone: 'title',
      cell: (mail) => (
        <button type="button" onClick={() => setOpen(mail)} className="block max-w-full text-left hover:text-brand-700">
          <span className="block font-medium wrap-anywhere text-ink-900">{mail.subject}</span>
          <span className="block text-[13px] break-all text-ink-500">to {mail.name ? `${mail.name}, ` : ''}{mail.to}</span>
        </button>
      ),
    },
    { key: 'kind', header: 'From', cell: (mail) => <span className="text-[13px]">{sourceOf(mail)}</span> },
    { key: 'time', header: 'Time', className: 'whitespace-nowrap', cell: (mail) => dateTime(mail.sent_at ?? mail.created_at) },
    { key: 'reaction', header: 'Reader', from: 'xl', cell: (mail) => reactionOf(mail) ?? <span className="text-ink-500">–</span> },
    { key: 'status', header: 'Status', phone: 'aside', cell: (mail) => <StatusOf mail={mail} /> },
  ];

  return (
    <>
      <PageHeader title="Delivery log" />
      {overview && !overview.is_delivering && <ServerNotice className="mb-4" />}
      {!!overview?.failed && (
        <Alert tone="error" title={`${plural(overview.failed, 'mail')} could not be delivered in the last 7 days`} className="mb-4" action={maySendAgain && <Button size="sm" variant="outline" href="/admin/settings/email">Check the mail server</Button>}>
          Open a failed mail to read the reason.{maySendAgain && ' On the page of the mail server you can send them again.'}
        </Alert>
      )}
      <Card flush>
        <FilterTabs list={list} name="status" label="Status" tabs={[{ value: '', label: 'All' }, ...Object.entries(STATUS).map(([value, { label }]) => ({ value, label }))]} />
        <FilterBar list={list} search="Search by address or subject" filters={[{ name: 'kind', label: 'From', all: 'All kinds of mail', options: Object.entries(KIND).map(([value, label]) => ({ value, label })) }]} />
        <DataTable caption="Mails" columns={columns} list={list} rowKey={(mail) => mail.id} empty={<EmptyState compact icon={<MailCheck />} title="No mails yet" text="Order confirmations, flows and campaigns appear here as soon as the shop writes them." />} />
      </Card>
      <SlideOver open={open !== null} onClose={() => setOpen(null)} title={open?.subject ?? 'Mail'} description={open ? `to ${open.to}` : undefined} wide>
        {open && <MailDetail key={open.id} mail={open} />}
      </SlideOver>
    </>
  );
}

function MailDetail({ mail }: { mail: LoggedMail }) {
  const detail = useAdminData<LoggedMailDetail>(`/email/log/${mail.id}`);
  const facts = [
    ['Status', <StatusOf key="status" mail={mail} />],
    ['From', sourceOf(mail)],
    ['Written', dateTime(mail.created_at)],
    ['Sent', mail.sent_at ? dateTime(mail.sent_at) : 'Not yet'],
    ...(mail.kind === 'shop' ? [] : [['Opened', mail.opened_at ? dateTime(mail.opened_at) : 'Not noticed'], ['Clicked', mail.clicked_at ? dateTime(mail.clicked_at) : 'No']]),
  ] as const;
  return (
    <div className="grid gap-4">
      {mail.error && <Alert tone={mail.status === 'failed' ? 'error' : 'warning'} title={mail.status === 'failed' ? 'It was given up' : 'The last try did not work; the shop tries again'}>{mail.error}</Alert>}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[13px] text-ink-500">{label}</dt>
            <dd className="mt-0.5 text-ink-900">{value}</dd>
          </div>
        ))}
      </dl>
      <Loaded of={detail}>{({ html }) => <MailFrame html={html} title={mail.subject} className="rounded-xl border border-line" />}</Loaded>
    </div>
  );
}
