'use client';

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Chip } from '@/components/admin/kit/entity-picker';
import { Form, FormField, FormLayout, FormSection, SwitchField, TextField, type Binding } from '@/components/admin/kit/form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { PhoneInput } from '@/components/ui/phone-input';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import { phoneProblem, readablePhone, toE164 } from '@/lib/phone';
import type { WhatsAppOverview } from '@/types/admin';
import { CardFooter, CheckAnswer, CheckButton, Guide, keepHint, KeysNote, LastCheck, Outside, SecretInput, useCheck, useIsSuperAdmin, WebhookCard } from '../parts';

interface Values {
  api_key: string;
  webhook_secret: string;
  phone_number_id: string;
  staff_phones: string[];
  is_active: boolean;
}

/** Numbers as chips. What stands in the text box counts as the last one, so that saving never forgets it. */
function TeamNumbers({ value, onChange, disabled, isRefused }: Binding<string[]> & { isRefused: boolean }) {
  const [typed, setTyped] = useState<{ text: string; value: string[]; problem?: string | null }>({ text: '', value });
  // Another list from outside, such as after "Discard", empties the box.
  const { text, problem } = typed.value === value ? typed : { text: '', problem: null };
  const numbers = text.trim() ? value.slice(0, -1) : value;

  function update(list: string[], next: string) {
    const all = next.trim() ? [...list, toE164(next) ?? next.trim()] : list;
    setTyped({ text: next, value: all });
    onChange(all);
  }

  function add() {
    if (!text.trim()) return;
    const phone = toE164(text);
    if (!phone) return setTyped({ ...typed, problem: phoneProblem(text) });
    update([...new Set([...numbers, phone])], '');
  }

  return (
    <div>
      <div className="flex gap-2">
        <PhoneInput
          autoComplete="off"
          value={text}
          disabled={disabled}
          className="min-w-0 flex-1"
          onChange={(e) => update(numbers, e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            add();
          }}
        />
        <Button variant="outline" className="min-h-11" disabled={disabled || !text.trim()} onClick={add}>
          Add
        </Button>
      </div>
      {/* A refusal of the server has its own message below. */}
      {problem && !isRefused && (
        <p role="alert" className="mt-1.5 text-[13px] font-medium text-rose">
          {problem}
        </p>
      )}
      {numbers.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {numbers.map((phone) => (
            <Chip key={phone} text={readablePhone(phone)} disabled={disabled} onRemove={() => update(numbers.filter((other) => other !== phone), text)} />
          ))}
        </ul>
      )}
    </div>
  );
}

interface ConnectionTabProps {
  overview: WhatsAppOverview;
  onSaved: (overview: WhatsAppOverview) => void;
  onNext: () => void;
}

export function ConnectionTab({ overview, onSaved, onNext }: ConnectionTabProps) {
  const [version, setVersion] = useState(0);
  const { webhook } = overview;
  return (
    <FormLayout
      aside={
        <>
          <Guide title="How to connect Snapkio" steps={GUIDE}>
            API access is part of certain Snapkio plans, and WhatsApp messages are paid from your Snapkio balance.
          </Guide>
          <WebhookCard service="Snapkio" webhook={webhook} last={webhook.last ? `${webhook.last.type || 'Notification'}, ${timeAgo(webhook.last.at)}` : 'Nothing has arrived yet.'}>
            Optional. In Snapkio open Developer, Webhooks, add this address for the event message.received and copy its signing secret into the form. Then you get a notice here when a customer writes to you.
          </WebhookCard>
        </>
      }
    >
      <ConnectionForm
        key={version}
        overview={overview}
        onNext={onNext}
        onSaved={(next) => {
          onSaved(next);
          setVersion(version + 1);
        }}
      />
    </FormLayout>
  );
}

function ConnectionForm({ overview: { connection, settings }, onSaved, onNext }: ConnectionTabProps) {
  const isSuper = useIsSuperAdmin();
  const confirm = useConfirm();
  const check = useCheck();
  const form = useAdminForm<Values, WhatsAppOverview>({
    initial: { ...settings, api_key: '', webhook_secret: '', is_active: connection.is_saved ? connection.is_active : true },
    save: (values) => adminApi.put<WhatsAppOverview>('/whatsapp/connection', values),
    savedMessage: 'WhatsApp connection saved',
    onSaved,
  });

  const remove = () =>
    confirm({
      title: 'Disconnect WhatsApp?',
      text: 'The key is deleted here and no more messages are sent. Your messages by event, the log and all consents stay saved.',
      confirmLabel: 'Disconnect',
      danger: true,
      run: async () => onSaved(await adminApi.del<WhatsAppOverview>('/whatsapp/connection')),
    });

  return (
    <Form form={form}>
      <FormSection title="Snapkio account">
        {!isSuper && <KeysNote />}
        <fieldset disabled={!isSuper} className="grid min-w-0 gap-4">
          <FormField form={form} name="api_key" label="API key" required={!connection.has_api_key} hint={connection.has_api_key ? keepHint(isSuper) : 'Starts with sk_live_. It is stored encrypted and never shown again.'}>
            {(f) => <SecretInput {...f} stored={connection.has_api_key} ending={connection.api_key_ending} />}
          </FormField>
          <TextField form={form} name="phone_number_id" label="ID of the sending number" required maxLength={36} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="0193a4f2-5d2e-7a10-9c41-6f0e2b7d1a01" hint="The id Snapkio gives your WhatsApp number (phoneNumberId). It is not the phone number itself." />
          <FormField form={form} name="webhook_secret" label="Signing secret of the webhook" hint={connection.has_webhook_secret ? keepHint(isSuper) : 'Optional. Starts with whsec_. Without it the store ignores notifications from Snapkio.'}>
            {(f) => <SecretInput {...f} stored={connection.has_webhook_secret} ending={connection.webhook_secret_ending} />}
          </FormField>
          <FormField form={form} name="staff_phones" label="Numbers of your team" hint="Up to five. They get the alerts for your team, for example about a new order.">
            {(f) => <TeamNumbers {...f} isRefused={Object.keys(form.errors).some((path) => path.startsWith('staff_phones'))} />}
          </FormField>
          <SwitchField form={form} name="is_active" label="Send WhatsApp messages" hint="Off = nothing is sent, and customers are not asked for their consent." />
        </fieldset>
        {isSuper && (
          <>
            {check.result ? <CheckAnswer result={check.result} /> : <LastCheck check={connection.check} />}
            <CardFooter form={form} always={!connection.is_saved}>
              <CheckButton busy={check.busy} disabled={form.saving} onClick={() => void check.run('/whatsapp/check', { api_key: form.values.api_key })}>
                Check key
              </CheckButton>
              {connection.is_saved && (
                <Button variant="ghost" icon={<Trash2 size={16} />} disabled={form.saving} onClick={() => void remove()}>
                  Disconnect
                </Button>
              )}
            </CardFooter>
          </>
        )}
      </FormSection>
      {connection.source === 'panel' && (
        <Alert
          className="mt-4"
          title="What comes next"
          action={
            <Button size="sm" variant="outline" onClick={onNext}>
              Choose messages
            </Button>
          }
        >
          Choose a template for each message you want to send, and send yourself a test.
        </Alert>
      )}
    </Form>
  );
}

const GUIDE = [
  <>
    Create an account at <Outside href="https://snapkio.com/">snapkio.com</Outside> and connect your WhatsApp Business number there.
  </>,
  <>
    Open Developer, then API keys, and create a <b className="font-semibold text-ink-900">live</b> key with the scopes <Scope>inbox.reply</Scope>, <Scope>templates.view</Scope> and <Scope>contacts.create</Scope>. It is shown only once.
  </>,
  <>Paste the key and the id of your sending number into this page. If you cannot find the id, ask Snapkio’s support for the “phoneNumberId”.</>,
];

function Scope({ children }: { children: string }) {
  return <code className="rounded bg-soft px-1.5 py-0.5 text-[13px] text-ink-900">{children}</code>;
}
