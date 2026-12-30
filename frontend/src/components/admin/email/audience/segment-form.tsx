'use client';

import { Form, SaveBar, TextField } from '@/components/admin/kit/form';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { RuleSet, Segment } from '@/types/email';
import { MailFormProvider } from '../form/context';
import { EVERYBODY, RulesEditor } from '../form/rules-editor';
import { AudienceCount } from './audience-count';

/** A saved audience, new or existing. */
export function SegmentForm({ segment, rules = EVERYBODY, onSaved }: { segment: Segment | null; rules?: RuleSet; onSaved: (segment: Segment) => void }) {
  const mayEdit = useAdmin().can('marketing', 'edit');
  const form = useAdminForm<{ name: string; rules: RuleSet }, Segment>({
    initial: { name: segment?.name ?? '', rules: segment?.rules ?? rules },
    save: (values) => (segment ? adminApi.put(`/email/segments/${segment.id}`, values) : adminApi.post('/email/segments', values)),
    onSaved,
    savedMessage: 'Audience saved.',
  });
  return (
    <MailFormProvider disabled={!mayEdit}>
      <Form form={form} className="grid gap-5">
        <TextField form={form} name="name" label="Name" hint="For example “Customers in Bihar”. Only you and your team see it." required maxLength={120} disabled={!mayEdit} />
        <section>
          <h3 className="mb-2 text-[13px] font-semibold text-ink-900">Who belongs to it?</h3>
          <RulesEditor value={form.values.rules} onChange={(next) => form.set('rules', next)} groups={null} path="rules" errors={form.errors} empty="Everybody who agreed to offers. Add a condition to choose some of them." />
        </section>
        <AudienceCount rules={form.values.rules} />
        <p className="text-[13px] text-ink-500">The audience stays up to date by itself: whoever fits the conditions on the day of sending gets the mail.</p>
        {mayEdit && <SaveBar form={form} saveLabel="Save audience" always={!segment} />}
      </Form>
    </MailFormProvider>
  );
}
