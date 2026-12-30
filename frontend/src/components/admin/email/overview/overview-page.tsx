'use client';

import { ChartLine, ChevronRight, GitBranch, Mail, Megaphone, Palette, Rocket } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { shortDate } from '@/lib/admin/dates';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { date, dateTime, number, plural, time } from '@/lib/format';
import type { EmailOverview } from '@/types/email';
import { MailChart, type ChartLine as Series } from '../shared/mail-chart';
import { MailCards, OPENED_HINT } from '../shared/numbers';
import { ServerNotice } from '../shared/server-notice';
import { CampaignPill } from '../shared/status';

const LINES: Series<'delivered' | 'opened' | 'clicked'>[] = [
  { key: 'delivered', label: 'Delivered', color: 'purple' },
  { key: 'opened', label: 'Opened', color: 'blue' },
  { key: 'clicked', label: 'Clicked', color: 'orange' },
];

const PLACES = [
  { href: '/admin/email/templates', icon: <Mail size={20} />, title: 'Shop mails', text: 'Order confirmation, welcome, password: change their words and look.' },
  { href: '/admin/email/flows', icon: <GitBranch size={20} />, title: 'Flows', text: 'Mails that leave by themselves, such as a reminder of a forgotten cart.' },
  { href: '/admin/email/campaigns', icon: <Megaphone size={20} />, title: 'Campaigns', text: 'One mail to many people, for a sale or new arrivals.' },
  { href: '/admin/email/brand', icon: <Palette size={20} />, title: 'Mail look & limits', text: 'Logo and colours of every mail, quiet hours and weekly limit.' },
];

export function OverviewPage() {
  const overview = useAdminData<EmailOverview>('/email/overview');
  return (
    <>
      <PageHeader
        title="E-mail overview"
        actions={
          <>
            <Button variant="outline" href="/admin/email/flows" icon={<GitBranch size={17} />}>Flows</Button>
            <Button href="/admin/email/campaigns" icon={<Megaphone size={17} />}>Campaigns</Button>
          </>
        }
      />
      <Loaded of={overview}>{(data) => <Content overview={data} />}</Loaded>
    </>
  );
}

function Content({ overview }: { overview: EmailOverview }) {
  const hasMails = overview.mails.queued > 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {!overview.is_delivering && <ServerNotice />}
      <MailCards mails={overview.mails} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <ChartCard title="Mails and their readers" help={OPENED_HINT} className="self-stretch">
          {hasMails ? (
            <MailChart label="Mails of flows and campaigns by day" lines={LINES} data={overview.timeline.map(({ date: day, ...counts }) => ({ ...counts, label: shortDate(day), title: date(day) }))} />
          ) : (
            <EmptyState compact icon={<Rocket />} title="No offers or reminders sent yet" text="A good start is the flow that reminds customers of a forgotten cart. It is ready; you only have to switch it on." action={<Button href="/admin/email/flows">Look at the flows</Button>} />
          )}
        </ChartCard>
        <div className="grid gap-4">
          <Card>
            <h2 className="text-lg">Right now</h2>
            <dl className="mt-2 divide-y divide-line text-sm">
              <Fact label="People who agreed to offers" value={number(overview.audience)} />
              <Fact label="Flows running" value={number(overview.active_flows)} href="/admin/email/flows" />
              <Fact label="People inside flows" value={number(overview.people_in_flows)} />
              <Fact label="Mails waiting to leave" value={number(overview.waiting)} href="/admin/email/log?status=queued" />
              <Fact label="Not delivered in 7 days" value={number(overview.failed)} href="/admin/email/log?status=failed" />
            </dl>
            {overview.quiet_until && <p className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-[13px] text-ink-900">Quiet hours: offers wait until {time(overview.quiet_until)}.</p>}
          </Card>
          <Card>
            <h2 className="text-lg">Campaigns on their way</h2>
            {overview.running_campaigns.length ? (
              <ul className="mt-2 divide-y divide-line">
                {overview.running_campaigns.map((campaign) => (
                  <li key={campaign.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      <Link href={`/admin/email/campaigns/${campaign.id}`} className="block truncate font-medium text-ink-900 hover:text-brand-700 hover:underline">{campaign.name}</Link>
                      {campaign.scheduled_at && <span className="text-[13px] text-ink-500">{dateTime(campaign.scheduled_at)}</span>}
                    </span>
                    <CampaignPill status={campaign.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-ink-500">None is planned or being sent.</p>
            )}
          </Card>
        </div>
      </div>
      <nav aria-label="E-mail studio" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {PLACES.map((place) => (
          <Link key={place.href} href={place.href} className="group flex gap-3 rounded-2xl border border-panel-line bg-surface p-4 shadow-card transition-colors hover:border-brand-300">
            <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">{place.icon}</span>
            <span className="min-w-0">
              <span className="block font-semibold text-ink-900 group-hover:text-brand-700">{place.title}</span>
              <span className="block text-[13px] text-ink-500">{place.text}</span>
            </span>
          </Link>
        ))}
      </nav>
      <p className="text-[13px] text-ink-500">{plural(overview.mails.queued, 'mail')} of flows and campaigns written in 30 days. Mails about orders and accounts are not counted here; you find them in the <Link href="/admin/email/log" className="font-medium text-brand-700 underline">delivery log</Link>.</p>
    </div>
  );
}

const Fact = ({ label, value, href }: { label: ReactNode; value: string; href?: string }) => (
  <div className="flex items-center justify-between gap-3 py-2">
    <dt>{href ? <Link href={href} className="inline-flex items-center gap-1 hover:text-brand-700 hover:underline">{label} <ChevronRight size={14} aria-hidden /></Link> : label}</dt>
    <dd className="font-semibold text-ink-900">{value}</dd>
  </div>
);
