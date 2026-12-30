'use client';

import { Copy, EllipsisVertical, GitBranch, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { EmptyState } from '@/components/ui/empty-state';
import { mailIcon } from '@/lib/admin/email/icons';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import { inr, number, plural } from '@/lib/format';
import type { FlowSummary } from '@/types/email';
import { rate } from '../shared/numbers';
import { FlowPill } from '../shared/status';
import { NewFlowDialog } from './new-flow-dialog';
import { useFlowActions } from './use-flow-actions';

export function FlowsPage() {
  const flows = useAdminData<FlowSummary[]>('/email/flows');
  const mayEdit = useAdmin().can('marketing', 'edit');
  const [isAdding, setAdding] = useState(false);
  return (
    <>
      <PageHeader
        title="Flows"
        actions={mayEdit && <Button icon={<Plus size={18} />} onClick={() => setAdding(true)}>New flow</Button>}
      />
      <Loaded of={flows}>
        {(list) => {
          const active = list.filter((flow) => flow.status === 'active');
          const paused = list.filter((flow) => flow.status === 'paused');
          return (
            <div className="grid gap-7">
              {active.length > 0 && <Group title="Running" flows={active} onChange={flows.reload} />}
              {paused.length > 0 && <Group title={active.length ? 'Switched off' : 'Ready to switch on'} note={active.length ? undefined : 'Open a flow, look at its mails, try it with the test run and switch it on. The reminder of a forgotten cart is a good first one.'} flows={paused} onChange={flows.reload} />}
              {!list.length && <div className="rounded-2xl border border-panel-line bg-surface shadow-card"><EmptyState icon={<GitBranch />} title="No flows" text="Start with a ready-made one, or build your own step by step." action={mayEdit && <Button onClick={() => setAdding(true)}>New flow</Button>} /></div>}
            </div>
          );
        }}
      </Loaded>
      <NewFlowDialog open={isAdding} onClose={() => setAdding(false)} />
    </>
  );
}

function Group({ title, note, flows, onChange }: { title: string; note?: string; flows: FlowSummary[]; onChange: () => void }) {
  return (
    <section>
      <h2 className="text-lg">{title} <span className="font-medium text-ink-500">({flows.length})</span></h2>
      {note && <p className="mt-0.5 max-w-3xl text-sm">{note}</p>}
      <ul className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 min-[90rem]:grid-cols-3">
        {flows.map((flow) => <FlowCard key={flow.id} flow={flow} onChange={onChange} />)}
      </ul>
    </section>
  );
}

function FlowCard({ flow, onChange }: { flow: FlowSummary; onChange: () => void }) {
  const router = useRouter();
  const { triggers } = useEmailSchema();
  const mayEdit = useAdmin().can('marketing', 'edit');
  const actions = useFlowActions();
  const trigger = triggers.find((item) => item.key === flow.trigger);
  const Glyph = mailIcon(flow.icon);
  const isActive = flow.status === 'active';
  const hasNumbers = flow.entered > 0 || flow.mails.queued > 0;
  return (
    <li className="relative flex flex-col rounded-2xl border border-panel-line bg-surface shadow-card transition-colors hover:border-brand-400">
      <div className="flex flex-1 items-start gap-3 p-4">
        <span aria-hidden className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', isActive ? 'bg-brand-600 text-on-brand' : 'bg-brand-50 text-brand-700')}><Glyph size={21} /></span>
        <div className="min-w-0 flex-1">
          <Link href={`/admin/email/flows/${flow.id}`} className="font-semibold text-ink-900 after:absolute after:inset-0 after:rounded-2xl hover:text-brand-700">{flow.name}</Link>
          <p className="mt-0.5 text-[13px] text-ink-600">{flow.description ?? trigger?.description}</p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-ink-500"><FlowPill status={flow.status} /> {plural(flow.steps, 'step')}{flow.people_now > 0 && ` · ${number(flow.people_now)} inside now`}</p>
        </div>
        {mayEdit && (
          <div className="relative z-1 -mt-1 -mr-1.5">
            <Dropdown
              align="end"
              label={`Actions for ${flow.name}`}
              trigger={<EllipsisVertical size={18} />}
              triggerClass="flex size-8 items-center justify-center rounded-lg text-ink-500 hover:bg-brand-50 hover:text-brand-700"
              items={[
                { label: 'Duplicate', icon: <Copy size={16} />, onSelect: () => void actions.duplicate(flow.id, (copy) => router.push(`/admin/email/flows/${copy.id}`)) },
                { label: isActive ? 'Delete (switch it off first)' : 'Delete', icon: <Trash2 size={16} />, danger: true, disabled: isActive, onSelect: () => void actions.remove(flow, onChange) },
              ]}
            />
          </div>
        )}
      </div>
      {hasNumbers && (
        <dl className="grid grid-cols-4 gap-1 border-t border-line px-4 py-2.5 text-center">
          {[['Came in', number(flow.entered)], ['Mails', number(flow.mails.delivered)], ['Clicked', rate(flow.mails.clicked, flow.mails.delivered)], ['Sales', inr(flow.mails.revenue)]].map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-xs text-ink-500">{label}</dt>
              <dd className="truncate text-sm font-bold text-ink-900">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}
