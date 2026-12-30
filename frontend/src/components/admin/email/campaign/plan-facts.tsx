import type { ReactNode } from 'react';
import { withExamples } from '@/lib/admin/email/design';
import { spanText } from '@/lib/admin/email/flow';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { dateTime, plural, time } from '@/lib/format';
import type { Campaign, Segment } from '@/types/email';

/** What is about to happen, in four lines. `at`: the time chosen, null for as soon as possible. */
export function PlanFacts({ campaign, at }: { campaign: Campaign; at: string | null }) {
  const { variables } = useEmailSchema();
  const segments = useAdminData<Segment[]>(campaign.segment_id ? '/email/segments' : null).data;
  const { audience, per_minute, quiet_until, rules } = campaign;
  const who = campaign.segment_id ? segments?.find((segment) => segment.id === campaign.segment_id)?.name : rules.rules.length ? 'chosen by conditions' : 'everybody who agreed to offers';
  const facts: [string, ReactNode][] = [
    ['Subject', withExamples(campaign.design.subject, variables)],
    ['To', <><b>{plural(audience, 'person', 'people')}</b>{who && `, ${who}`}</>],
    ['Begins', at ? dateTime(at) : quiet_until ? `at ${time(quiet_until)}, when the quiet hours are over` : 'within a minute'],
    ['Takes', audience > per_minute ? `about ${spanText(Math.ceil(audience / per_minute))}` : 'about a minute'],
  ];
  return (
    <dl className="divide-y divide-line text-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="grid grid-cols-[6rem_1fr] gap-3 py-2.5">
          <dt className="text-ink-500">{label}</dt>
          <dd className="text-ink-900 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
