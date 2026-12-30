'use client';

import { CalendarX, ChartLine, Copy, EllipsisVertical, Pause, Play, Square, Trash2, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dropdown } from '@/components/ui/dropdown';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { shortDate } from '@/lib/admin/dates';
import { withExamples } from '@/lib/admin/email/design';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { date, dateTime, isoDate, number, time } from '@/lib/format';
import type { Campaign, CampaignRecipient, CampaignStats } from '@/types/email';
import { Thumbnail } from '../builder/starters';
import { MailStudio } from '../builder/studio';
import { MailChart, type ChartLine as Series } from '../shared/mail-chart';
import { LinkList, MailCards, OPENED_HINT } from '../shared/numbers';
import { CampaignPill } from '../shared/status';
import { PlanFacts } from './plan-facts';
import { useCampaignActions } from './use-campaign-actions';

const LIST = '/admin/email/campaigns';
const REFRESH_MS = 5000;
const HOUR = 3_600_000;
/** Up to this many hours the chart goes hour by hour, then day by day. */
const HOURS_SHOWN = 48;
const LINES: Series<'opened' | 'clicked'>[] = [
  { key: 'opened', label: 'Opened', color: 'blue' },
  { key: 'clicked', label: 'Clicked', color: 'orange' },
];

interface CampaignReportProps {
  campaign: Campaign;
  onChange: (campaign: Campaign) => void;
  /** Asks for the campaign again while it is being sent. */
  onRefresh: () => void;
}

export function CampaignReport({ campaign, onChange, onRefresh }: CampaignReportProps) {
  const router = useRouter();
  const confirm = useConfirm();
  const toast = useToast();
  const actions = useCampaignActions();
  const { variables } = useEmailSchema();
  const mayEdit = useAdmin().can('marketing', 'edit');
  const stats = useAdminData<CampaignStats>(`/email/campaigns/${campaign.id}/stats`);
  const [isReading, setReading] = useState(false);
  const { status } = campaign;
  const isMoving = status === 'scheduled' || status === 'sending';
  const { reload: reloadStats, reloadQuietly: refreshStats } = stats;
  // Sent "now" is planned for this minute; only a later time is worth showing.
  const startsAt = campaign.scheduled_at && Date.parse(campaign.scheduled_at) > Date.parse(campaign.updated_at) + 60_000 ? campaign.scheduled_at : null;

  useEffect(() => {
    if (!isMoving) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      onRefresh();
      refreshStats();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [isMoving, onRefresh, refreshStats]);

  const act = async (action: 'pause' | 'resume' | 'cancel', done: string) => {
    onChange(await adminApi.post<Campaign>(`/email/campaigns/${campaign.id}/${action}`));
    reloadStats();
    toast.success(done);
  };
  const quietly = (work: Promise<void>) => void work.catch((error: unknown) => toast.error(errorMessage(error)));
  const stop = () =>
    confirm({
      title: 'Stop this campaign for good?',
      text: 'Whoever has not got the mail yet will not get it. This cannot be undone; to go on later, use “Pause” instead.',
      confirmLabel: 'Stop it',
      danger: true,
      run: () => act('cancel', 'The campaign was stopped.'),
    });

  return (
    <>
      <PageHeader
        title={campaign.name}
        description={withExamples(campaign.design.subject, variables)}
        crumbs={[{ label: 'Campaigns', href: LIST }]}
        badge={<CampaignPill status={status} />}
        actions={
          mayEdit && (
            <>
              {status === 'scheduled' && <Button variant="outline" icon={<CalendarX size={17} />} onClick={() => quietly(act('cancel', 'Sending is cancelled. The campaign is a draft again.'))}>Cancel sending</Button>}
              {status === 'sending' && <Button variant="outline" icon={<Pause size={17} />} onClick={() => quietly(act('pause', 'Paused. Nothing further leaves.'))}>Pause</Button>}
              {status === 'paused' && <Button icon={<Play size={17} />} onClick={() => quietly(act('resume', 'It goes on.'))}>Go on</Button>}
              {(status === 'sending' || status === 'paused') && <Button variant="danger" icon={<Square size={15} />} onClick={() => void stop()}>Stop</Button>}
              <Dropdown
                align="end"
                label="More"
                trigger={<EllipsisVertical size={18} />}
                triggerClass="flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-ink-900 hover:bg-brand-50"
                items={[
                  { label: 'Use again as a new campaign', icon: <Copy size={16} />, onSelect: () => void actions.duplicate(campaign.id, (copy) => router.push(`${LIST}/${copy.id}`)) },
                  { label: 'Delete', icon: <Trash2 size={16} />, danger: true, disabled: isMoving || status === 'paused', onSelect: () => void actions.remove(campaign, () => router.push(LIST)) },
                ]}
              />
            </>
          )
        }
      />
      {status === 'scheduled' ? (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card>
            <h2 className="text-lg">{startsAt ? 'It leaves by itself' : 'It leaves in a moment'}</h2>
            <p className="mt-1 mb-2 text-sm">{startsAt ? 'Nothing more to do. The people are counted again when it leaves.' : 'This page shows by itself how it goes.'} To change something, cancel sending first.</p>
            <PlanFacts campaign={campaign} at={startsAt} />
          </Card>
          <Card>
            <h2 className="mb-3 text-lg">The mail</h2>
            <button type="button" onClick={() => setReading(true)} className="block h-96 w-full overflow-hidden rounded-xl border border-line hover:border-brand-500" aria-label="Look at the mail"><Thumbnail design={campaign.design} use={{ type: 'campaign' }} /></button>
          </Card>
        </div>
      ) : (
        <Loaded of={stats}>{(data) => <Report campaign={campaign} stats={data} onRead={() => setReading(true)} />}</Loaded>
      )}
      {isReading && <MailStudio title={campaign.name} use={{ type: 'campaign' }} design={campaign.design} readOnly backLabel="Back to the campaign" onClose={() => setReading(false)} save={{ label: '', done: '', run: async () => undefined }} />}
    </>
  );
}

/** Points without gaps from the first to the last reaction: hour by hour at first, day by day for a longer time. */
function pointsOf(timeline: CampaignStats['timeline']) {
  const first = timeline[0];
  const last = timeline.at(-1);
  if (!first || !last) return [];
  const start = Date.parse(first.at);
  const isHourly = (Date.parse(last.at) - start) / HOUR <= HOURS_SHOWN;
  const keyOf = (at: number) => (isHourly ? String(Math.floor(at / HOUR)) : isoDate(new Date(at)));
  const sums = new Map<string, { opened: number; clicked: number }>();
  for (const { at, opened, clicked } of timeline) {
    const key = keyOf(Date.parse(at));
    const before = sums.get(key) ?? { opened: 0, clicked: 0 };
    sums.set(key, { opened: before.opened + opened, clicked: before.clicked + clicked });
  }
  const step = isHourly ? HOUR : 24 * HOUR;
  const count = Math.floor((Date.parse(last.at) - start) / step) + 2;
  const points = Array.from({ length: count }, (_, i) => new Date(start + i * step)).filter((at) => keyOf(at.getTime()) <= keyOf(Date.parse(last.at)));
  return points.map((at) => ({ ...(sums.get(keyOf(at.getTime())) ?? { opened: 0, clicked: 0 }), label: isHourly ? time(at) : shortDate(isoDate(at)), title: isHourly ? dateTime(at) : date(at) }));
}

function Report({ campaign, stats, onRead }: { campaign: Campaign; stats: CampaignStats; onRead: () => void }) {
  const { pending, sent, skipped, total } = stats.recipients;
  const share = (count: number) => (total ? (count / total) * 100 : 0);
  const points = pointsOf(stats.timeline);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <Card>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-lg">{campaign.status === 'sending' ? 'On its way' : campaign.status === 'paused' ? 'Paused' : campaign.status === 'cancelled' ? 'Stopped before the end' : 'Everything is written'}</h2>
          <p className="text-[13px] text-ink-500">{campaign.started_at && `Began ${dateTime(campaign.started_at)}`}{campaign.finished_at && ` · ended ${dateTime(campaign.finished_at)}`}</p>
        </div>
        <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share(sent + skipped))} className="mt-3 flex h-3 overflow-hidden rounded-full bg-brand-50">
          <span className="bg-brand-600 transition-[width]" style={{ width: `${share(sent)}%` }} />
          <span className="border-l-2 border-surface bg-(--chart-8) transition-[width]" style={{ width: `${share(skipped)}%` }} />
        </div>
        <p className="mt-2 text-sm"><b className="text-ink-900">{number(sent)}</b> of {number(total)} written{skipped > 0 && <> · {number(skipped)} left out</>}{pending > 0 && <> · {number(pending)} still to come</>}</p>
        {campaign.status === 'sending' && campaign.quiet_until && <p className="mt-2 rounded-lg bg-brand-50 px-3 py-2 text-[13px] text-ink-900">Quiet hours: the mails leave from {time(campaign.quiet_until)} on.</p>}
        {stats.skipped.length > 0 && (
          <ul className="mt-2 grid gap-0.5 text-[13px] text-ink-500">
            {stats.skipped.map((entry) => <li key={entry.reason}>{number(entry.count)} left out: {entry.reason}</li>)}
          </ul>
        )}
      </Card>
      <MailCards mails={stats.mails} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <ChartCard title="When it was read" help={OPENED_HINT}>
          {points.length ? <MailChart label="Opened and clicked mails over time" lines={LINES} data={points} /> : <EmptyState compact icon={<ChartLine />} title="Nobody has reacted yet" text="Most readers open a mail within the first day." />}
        </ChartCard>
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4">
          <ChartCard title="Links that were clicked">
            {stats.links.length ? <LinkList links={stats.links} /> : <p className="text-sm text-ink-500">No link was clicked yet.</p>}
          </ChartCard>
          <Card>
            <h2 className="mb-3 text-lg">The mail</h2>
            <button type="button" onClick={onRead} aria-label="Look at the mail" className="block h-56 w-full overflow-hidden rounded-xl border border-line hover:border-brand-500"><Thumbnail design={campaign.design} use={{ type: 'campaign' }} /></button>
          </Card>
        </div>
      </div>
      <Recipients id={campaign.id} />
    </div>
  );
}

const RESULTS = { opened: 'Opened', clicked: 'Clicked', unsubscribed: 'Unsubscribed', failed: 'Not delivered' } as const;

function resultOf(person: CampaignRecipient) {
  if (person.status === 'skipped') return <TonePill tone="gray">Left out</TonePill>;
  if (person.status === 'pending') return <TonePill tone="amber">Still to come</TonePill>;
  if (person.failed_at) return <TonePill tone="rose">Not delivered</TonePill>;
  if (person.unsubscribed_at) return <TonePill tone="rose">Unsubscribed</TonePill>;
  if (person.clicked_at) return <TonePill tone="mint">Clicked</TonePill>;
  if (person.opened_at) return <TonePill tone="blue">Opened</TonePill>;
  return <TonePill tone={person.sent_at ? 'brand' : 'amber'}>{person.sent_at ? 'Delivered' : 'Waiting to leave'}</TonePill>;
}

function Recipients({ id }: { id: number }) {
  const list = useAdminList<CampaignRecipient, unknown, 'status' | 'result'>(`/email/campaigns/${id}/recipients`, { filters: ['status', 'result'], defaults: { sort: 'email' } });
  const columns: AdminColumn<CampaignRecipient>[] = [
    { key: 'person', header: 'Person', sort: 'email', phone: 'title', cell: (person) => <><span className="block font-medium text-ink-900">{person.name ?? person.email}</span>{person.name && <span className="block text-[13px] break-all text-ink-500">{person.email}</span>}</> },
    { key: 'result', header: 'Result', phone: 'aside', cell: resultOf },
    { key: 'sent', header: 'Delivered', sort: 'newest', className: 'whitespace-nowrap', cell: (person) => (person.sent_at ? dateTime(person.sent_at) : <span className="text-ink-500">–</span>) },
    { key: 'reason', header: 'Note', cell: (person) => person.reason ?? (person.clicked_at ? `Clicked ${dateTime(person.clicked_at)}` : person.opened_at ? `Opened ${dateTime(person.opened_at)}` : <span className="text-ink-500">–</span>) },
  ];
  return (
    <Card flush>
      <h2 className="px-4 pt-4 text-lg sm:px-5">Who got it</h2>
      <FilterTabs list={list} name="status" label="Status" tabs={[{ value: '', label: 'All' }, { value: 'sent', label: 'Written' }, { value: 'skipped', label: 'Left out' }, { value: 'pending', label: 'Still to come' }]} />
      <FilterBar list={list} search="Search by name or address" filters={[{ name: 'result', label: 'Result', all: 'Every result', options: Object.entries(RESULTS).map(([value, label]) => ({ value, label })) }]} />
      <DataTable caption="People of this campaign" columns={columns} list={list} rowKey={(person) => person.email} empty={<EmptyState compact icon={<Users />} title="Nobody here" text="People appear here as soon as sending begins." />} />
    </Card>
  );
}
