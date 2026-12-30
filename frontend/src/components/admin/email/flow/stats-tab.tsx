'use client';

import { ChartLine, ChartNoAxesColumn, Mail } from 'lucide-react';
import { useState } from 'react';
import { Segmented } from '@/components/admin/design/controls/parts';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { Loaded } from '@/components/admin/kit/states';
import { EmptyState } from '@/components/ui/empty-state';
import { shortDate } from '@/lib/admin/dates';
import { withExamples } from '@/lib/admin/email/design';
import { allSteps } from '@/lib/admin/email/flow';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { date, inr, number } from '@/lib/format';
import type { Flow, FlowStats, MailNumbers } from '@/types/email';
import { MailChart, type ChartLine as Series } from '../shared/mail-chart';
import { LinkList, MailCards, OPENED_HINT, rate } from '../shared/numbers';

const RANGES = [{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '', label: 'All' }] as const;
const LINES: Series<'entered' | 'mails' | 'goal'>[] = [
  { key: 'entered', label: 'Came in', color: 'purple' },
  { key: 'mails', label: 'Mails', color: 'blue' },
  { key: 'goal', label: 'Reached the goal', color: 'orange' },
];

export function StatsTab({ flow }: { flow: Flow }) {
  const [days, setDays] = useState<(typeof RANGES)[number]['value']>('30');
  const stats = useAdminData<FlowStats>(`/email/flows/${flow.id}/stats`, { days: days || undefined });
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Segmented label="Time" value={days} onChange={setDays} options={RANGES} className="justify-self-start" />
      <Loaded of={stats}>{(data) => <Numbers flow={flow} stats={data} />}</Loaded>
    </div>
  );
}

interface MailRow {
  id: string;
  subject: string;
  mails: MailNumbers;
}

function Numbers({ flow, stats }: { flow: Flow; stats: FlowStats }) {
  const { variables } = useEmailSchema();
  const { people } = stats;
  const entered = people.active + people.done + people.goal + people.stopped + people.failed;
  const subjects = new Map(allSteps(flow.doc.steps).flatMap((step) => (step.type === 'email' ? [[step.id, step.settings.design.subject] as const] : [])));
  const rows: MailRow[] = Object.entries(stats.steps).flatMap(([id, { mails }]) => (mails ? [{ id, subject: withExamples(subjects.get(id) ?? '', variables) || 'A mail that was deleted', mails }] : []));
  const columns: AdminColumn<MailRow>[] = [
    { key: 'subject', header: 'Mail', phone: 'title', cell: (row) => <span className="font-medium text-ink-900">{row.subject}</span> },
    { key: 'delivered', header: 'Delivered', align: 'right', cell: (row) => number(row.mails.delivered) },
    { key: 'opened', header: 'Opened', align: 'right', cell: (row) => rate(row.mails.opened, row.mails.delivered) },
    { key: 'clicked', header: 'Clicked', align: 'right', cell: (row) => rate(row.mails.clicked, row.mails.delivered) },
    { key: 'orders', header: 'Orders', align: 'right', cell: (row) => number(row.mails.orders) },
    { key: 'revenue', header: 'Sales', align: 'right', cell: (row) => inr(row.mails.revenue) },
  ];
  if (!entered && !stats.mails.queued) return <div className="rounded-2xl border border-panel-line bg-surface shadow-card"><EmptyState icon={<ChartNoAxesColumn />} title="No numbers in this time" text="They appear as soon as the first people have come in." /></div>;
  return (
    <>
      <StatRow>
        <StatCard label="Came in" value={number(entered)} note={people.refused ? `${number(people.refused)} not let in by the conditions` : 'in this time'} />
        <StatCard label="Inside now" value={number(people.active)} />
        <StatCard label="Finished" value={number(people.done)} />
        <StatCard label="Reached the goal" value={flow.doc.goal === 'none' ? '–' : rate(people.goal, entered)} note={flow.doc.goal === 'none' ? 'This flow has no goal' : `${number(people.goal)} of ${number(entered)}`} />
      </StatRow>
      <MailCards mails={stats.mails} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <ChartCard title="Day by day">
          <MailChart label="People and mails by day" lines={LINES} data={stats.timeline.map(({ date: day, ...counts }) => ({ ...counts, label: shortDate(day), title: date(day) }))} />
        </ChartCard>
        <ChartCard title="Links that were clicked">
          {stats.links.length ? <LinkList links={stats.links} /> : <p className="text-sm text-ink-500">No link was clicked in this time.</p>}
        </ChartCard>
      </div>
      <ChartCard title="Mail by mail" help={OPENED_HINT} flush>
        <DataTable caption="Mails of this flow" columns={columns} rows={rows} rowKey={(row) => row.id} empty={<EmptyState compact icon={<Mail />} title="No mails yet" text="Nobody has reached a mail of this flow in this time." />} />
      </ChartCard>
    </>
  );
}
