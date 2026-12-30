'use client';

import { Form, FormSection, SaveBar } from '@/components/admin/kit/form';
import { Loaded } from '@/components/admin/kit/states';
import { Card } from '@/components/ui/card';
import { adminApi } from '@/lib/admin/api';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { EmailRules } from '@/types/email';
import { MailFormProvider } from '../form/context';
import { MailForm } from '../form/mail-form';
import { prefixed } from './prefixed';

const PATH = '/email/rules';

export function RulesForm() {
  const rules = useAdminData<EmailRules>(PATH);
  return <Loaded of={rules}>{(data) => <Editor rules={data} />}</Loaded>;
}

function Editor({ rules }: { rules: EmailRules }) {
  const schema = useEmailSchema();
  const mayEdit = useAdmin().can('marketing', 'edit');
  const form = useAdminForm<{ rules: EmailRules }, EmailRules>({
    initial: { rules },
    save: (values) => prefixed('rules', adminApi.put<EmailRules>(PATH, { rules: values.rules })),
    onSaved: (saved) => form.reset({ rules: saved }),
    savedMessage: 'Saved.',
  });
  return (
    <MailFormProvider disabled={!mayEdit}>
      <Form form={form} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <FormSection title="For offers and reminders" help="These limits hold for flows and campaigns together.">
          <div className="max-w-xl">
            <MailForm fields={schema.rules} values={{ ...form.values.rules }} onChange={(key, value) => form.set('rules', (now) => ({ ...now, [key]: value }))} path="rules" errors={form.errors} />
          </div>
        </FormSection>
        <Card>
          <h2 className="text-base">What the shop takes care of</h2>
          <ul className="mt-2 grid list-disc gap-2 pl-5 text-sm marker:text-brand-600">
            <li>Offers go only to people who agreed to them, at the checkout, in their account or on the newsletter form.</li>
            <li>Every offer has a link to unsubscribe. One click is enough, and it counts for all offers.</li>
            <li>Mails about orders and accounts always go out at once, whatever is set here.</li>
          </ul>
        </Card>
        {mayEdit && <div className="contents *:lg:col-span-2"><SaveBar form={form} /></div>}
      </Form>
    </MailFormProvider>
  );
}
