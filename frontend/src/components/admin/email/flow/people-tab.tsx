'use client';

import { Flag, LogIn, UserX, Users } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { adminApi } from '@/lib/admin/api';
import { OUTCOMES, allSteps, stepText } from '@/lib/admin/email/flow';
import { mailIcon } from '@/lib/admin/email/icons';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { dateTime } from '@/lib/format';
import type { EmailSchema, Flow, FlowJourney, FlowPerson } from '@/types/email';

const STATUS = {
  active: { label: 'Inside', tone: 'brand' },
  done: { label: 'Finished', tone: 'mint' },
  goal: { label: 'Reached the goal', tone: 'mint' },
  stopped: { label: 'Taken out', tone: 'gray' },
  failed: { label: 'Error', tone: 'rose' },
  refused: { label: 'Not let in', tone: 'gray' },
} as const satisfies Record<FlowPerson['status'], { label: string; tone: string }>;

const StatusOf = ({ person }: { person: FlowPerson }) => <TonePill tone={STATUS[person.status].tone}>{STATUS[person.status].label}</TonePill>;

function nameOfStep(flow: Flow, schema: EmailSchema, id: string | null): string {
  const step = allSteps(flow.doc.steps).find((item) => item.id === id);
  if (!step) return id ? 'A step that was deleted' : '';
  const text = stepText(step, schema);
  return `${schema.steps.find((item) => item.key === step.type)?.label}${text ? `: ${text}` : ''}`;
}

/** Everybody who came in, where they are, and what comes next for them. */
export function PeopleTab({ flow, onChange }: { flow: Flow; onChange: () => void }) {
  const schema = useEmailSchema();
  const list = useAdminList<FlowPerson, unknown, 'status' | 'step'>(`/email/flows/${flow.id}/people`, { filters: ['status', 'step'], defaults: { sort: 'newest' } });
  const [open, setOpen] = useState<FlowPerson | null>(null);
  const next = (person: FlowPerson) => (person.status !== 'active' ? (person.reason ?? '') : nameOfStep(flow, schema, person.step_id));

  const columns: AdminColumn<FlowPerson>[] = [
    {
      key: 'person',
      header: 'Person',
      phone: 'title',
      cell: (person) => (
        <button type="button" onClick={() => setOpen(person)} className="block max-w-full text-left hover:text-brand-700">
          <span className="block font-medium text-ink-900">{person.name ?? person.email}</span>
          {person.name && <span className="block text-[13px] break-all text-ink-500">{person.email}</span>}
        </button>
      ),
    },
    { key: 'status', header: 'Status', phone: 'aside', cell: (person) => <StatusOf person={person} /> },
    { key: 'next', header: 'Next step', cell: (person) => (next(person) ? <span className="line-clamp-2 text-[13px]">{next(person)}</span> : <span className="text-ink-500">–</span>) },
    { key: 'due', header: 'When', className: 'whitespace-nowrap', sort: 'next', cell: (person) => (person.status === 'active' && person.due_at ? (Date.parse(person.due_at) <= Date.now() ? 'In a moment' : dateTime(person.due_at)) : <span className="text-ink-500">–</span>) },
    { key: 'entered', header: 'Came in', from: 'xl', className: 'whitespace-nowrap', sort: 'newest', cell: (person) => dateTime(person.entered_at) },
  ];

  return (
    <Card flush>
      <FilterTabs list={list} name="status" label="Status" tabs={[{ value: '', label: 'All' }, ...Object.entries(STATUS).map(([value, { label }]) => ({ value, label }))]} />
      <FilterBar list={list} search="Search by name or address" filters={[{ name: 'step', label: 'Step', all: 'At every step', options: allSteps(flow.doc.steps).map((step) => ({ value: step.id, label: nameOfStep(flow, schema, step.id) })) }]} />
      <DataTable caption="People in this flow" columns={columns} list={list} rowKey={(person) => person.id} empty={<EmptyState compact icon={<Users />} title="Nobody has come in yet" text={flow.status === 'active' ? 'People appear here as soon as the start of the flow happens.' : 'Switch the flow on first. The test run shows you beforehand what would happen.'} />} />
      <SlideOver open={open !== null} onClose={() => setOpen(null)} title={open?.name ?? open?.email ?? ''} description={open?.name ? open.email : undefined}>
        {open && (
          <Journey
            key={open.id}
            flow={flow}
            person={open}
            onStopped={() => {
              setOpen(null);
              list.reload();
              onChange();
            }}
          />
        )}
      </SlideOver>
    </Card>
  );
}

function Journey({ flow, person, onStopped }: { flow: Flow; person: FlowPerson; onStopped: () => void }) {
  const path = `/email/flows/${flow.id}/people/${person.id}`;
  const schema = useEmailSchema();
  const { can } = useAdmin();
  const confirm = useConfirm();
  const toast = useToast();
  const journey = useAdminData<FlowJourney>(path);
  const stop = () =>
    confirm({
      title: `Take ${person.name ?? person.email} out of the flow?`,
      text: 'No further step happens for this person. Mails that were sent stay sent.',
      confirmLabel: 'Take out',
      danger: true,
      run: async () => {
        await adminApi.post(`${path}/stop`);
        toast.success('Taken out of the flow.');
        onStopped();
      },
    });
  return (
    <Loaded of={journey}>
      {(data) => (
        <div className="grid gap-5">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <StatusOf person={data} />
            {data.user_id && can('customers') && <Link href={`/admin/customers/${data.user_id}`} className="font-medium text-brand-700 hover:underline">Open the customer</Link>}
          </div>
          {data.reason && <p className="text-sm">{data.reason}</p>}
          <ol className="ml-3 grid gap-4 border-l-2 border-panel-line pl-5">
            <Entry at={data.entered_at} title={data.status === 'refused' ? 'Was not let in' : 'Came into the flow'} icon={<LogIn size={14} />} />
            {data.log.map((entry, i) => {
              const step = allSteps(flow.doc.steps).find((item) => item.id === entry.step_id);
              const Glyph = mailIcon(schema.steps.find((item) => item.key === step?.type)?.icon ?? '');
              return (
                <Entry key={i} at={entry.at} title={entry.mail?.subject ?? nameOfStep(flow, schema, entry.step_id)} icon={<Glyph size={14} />}>
                  {OUTCOMES[entry.outcome]}{entry.detail && `: ${entry.detail}`}
                  {entry.mail && <> · {entry.mail.failed_at ? 'could not be delivered' : entry.mail.sent_at ? `left ${dateTime(entry.mail.sent_at)}` : 'waiting to leave'}{entry.mail.clicked_at ? ' · clicked' : entry.mail.opened_at ? ' · opened' : ''}</>}
                </Entry>
              );
            })}
            {data.status === 'active' ? (
              <Entry at={data.due_at} title={`Next: ${nameOfStep(flow, schema, data.step_id)}`} isOpen>{data.is_waiting ? 'Waiting' : 'Next in line'}</Entry>
            ) : (
              data.ended_at && <Entry at={data.ended_at} title={STATUS[data.status].label} icon={<Flag size={14} />} />
            )}
          </ol>
          {data.status === 'active' && can('marketing', 'edit') && <Button variant="outline" icon={<UserX size={17} />} onClick={() => void stop()}>Take out of the flow</Button>}
        </div>
      )}
    </Loaded>
  );
}

const Entry = ({ at, title, icon, isOpen, children }: { at: string | null; title: string; icon?: ReactNode; isOpen?: boolean; children?: ReactNode }) => (
  <li className="relative text-sm">
    <span aria-hidden className={`absolute top-0 -left-[33px] flex size-6 items-center justify-center rounded-full border-2 bg-surface ${isOpen ? 'border-dashed border-brand-400' : 'border-brand-600 text-brand-700'}`}>{icon}</span>
    <p className="font-semibold text-ink-900 wrap-anywhere">{title}</p>
    {children && <p className="text-[13px] text-ink-600">{children}</p>}
    {at && <p className="text-xs text-ink-500">{dateTime(at)}</p>}
  </li>
);
