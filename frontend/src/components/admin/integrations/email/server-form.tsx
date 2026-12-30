'use client';

import { Trash2 } from 'lucide-react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Form, FormField, FormSection, SwitchField, TextField } from '@/components/admin/kit/form';
import { NumberInput } from '@/components/admin/kit/inputs';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { RadioCards } from '@/components/ui/choice';
import { Select } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdminForm } from '@/lib/admin/use-admin-form';
import type { EmailServer, MailProvider } from '@/types/admin';
import { CardFooter, CheckAnswer, CheckButton, keepHint, KeysNote, LastCheck, SecretInput, useCheck, useIsSuperAdmin } from '../parts';
import { domainOf, isFreeMail, providerOf, PROVIDERS } from './providers';

type Values = EmailServer['settings'] & { pass: string; is_active: boolean };

const ENCRYPTION = [
  { value: 'tls', label: 'STARTTLS (port 587)' },
  { value: 'ssl', label: 'SSL (port 465)' },
  { value: 'none', label: 'None (local server only)' },
];
const PORTS = { tls: 587, ssl: 465, none: 25 } as const;

interface ServerFormProps {
  server: EmailServer;
  onSaved: (server: EmailServer) => void;
  /** The guide beside the form follows the provider chosen here. */
  onProvider: (provider: MailProvider) => void;
}

/** Give it a new key after saving, so that it starts again from what the server has stored. */
export function ServerForm({ server: { connection, settings, in_force }, onSaved, onProvider }: ServerFormProps) {
  const isSuper = useIsSuperAdmin();
  const confirm = useConfirm();
  const check = useCheck();
  const form = useAdminForm<Values, EmailServer>({
    initial: { ...settings, from_name: settings.from_name || in_force.from_name, pass: '', is_active: connection.is_saved ? connection.is_active : true },
    save: (values) => adminApi.put<EmailServer>('/settings/email', values),
    savedMessage: 'E-mail server saved',
    onSaved,
  });
  const { values } = form;
  const provider = providerOf(values.provider);
  const isSameLogin = values.host === settings.host && values.user === settings.user;
  const keepsPassword = connection.has_pass && isSameLogin;

  function choose(next: MailProvider) {
    form.patch({ provider: next, ...providerOf(next).server });
    check.clear();
    onProvider(next);
  }

  const remove = () =>
    confirm({
      title: 'Remove this e-mail server?',
      text: 'The address, user name and password are deleted here. E-mails then leave the way it is set up in the file on the server, or not at all.',
      confirmLabel: 'Remove server',
      danger: true,
      run: async () => onSaved(await adminApi.del<EmailServer>('/settings/email')),
    });

  return (
    <Form form={form}>
      <FormSection title="Your e-mail account">
        {!isSuper && <KeysNote />}
        <fieldset disabled={!isSuper} className="grid min-w-0 gap-5">
          <RadioCards legend="Who is your e-mail provider?" value={values.provider} onChange={choose} options={PROVIDERS.map(({ value, name, note }) => ({ value, title: name, description: note, disabled: !isSuper }))} className="sm:grid-cols-2 2xl:grid-cols-4" />
          {provider.tip && <Alert tone="warning">{provider.tip}</Alert>}
          <div className="grid gap-4 md:grid-cols-[minmax(0,1.6fr)_7rem_minmax(0,1.2fr)]">
            <TextField form={form} name="host" label="Server name" required maxLength={190} autoCapitalize="none" spellCheck={false} placeholder="smtp.example.com" />
            <FormField form={form} name="port" label="Port" required>
              {(f) => <NumberInput {...f} />}
            </FormField>
            <FormField form={form} name="encryption" label="Encryption" required>
              {(f) => (
                <Select
                  options={ENCRYPTION}
                  value={f.value}
                  disabled={f.disabled}
                  onChange={(e) => {
                    const encryption = e.target.value as Values['encryption'];
                    // The usual port follows; an unusual one was typed on purpose.
                    form.patch({ encryption, ...(Object.values<number>(PORTS).includes(values.port) && { port: PORTS[encryption] }) });
                  }}
                />
              )}
            </FormField>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <TextField form={form} name="user" label="User name" maxLength={190} autoComplete="off" autoCapitalize="none" spellCheck={false} hint={provider.userHint} onBlur={() => !values.from && values.user.includes('@') && form.set('from', values.user)} />
            <FormField form={form} name="pass" label={provider.passwordLabel} hint={keepsPassword ? keepHint(isSuper) : connection.has_pass ? 'Enter it again, because the server or the user name is another one.' : undefined}>
              {(f) => <SecretInput {...f} stored={keepsPassword} ending={connection.pass_ending} />}
            </FormField>
          </div>
        </fieldset>
      </FormSection>

      <FormSection title="Sender" columns={2} className="mt-4">
        <fieldset disabled={!isSuper} className="contents">
          <TextField form={form} name="from_name" label="Sender name" required maxLength={80} placeholder="GIMT.Store" />
          <TextField
            form={form}
            name="from"
            label="Sender address"
            type="email"
            required
            placeholder="orders@gimt.store"
            hint={isFreeMail(domainOf(values.from)) ? 'It works, but an address of your own domain looks more trustworthy and lands in the spam folder less often.' : 'Your e-mail account must be allowed to send from it.'}
          />
          <TextField form={form} name="reply_to" label="Answers go to" type="email" placeholder="support@gimt.store" hint="Empty = answers go to the sender address." />
          <SwitchField form={form} name="is_active" label="Send e-mails through this server" hint="Off = the settings stay saved, but are not used." className="md:pt-7" />
        </fieldset>
        {isSuper && (
          <div className="grid gap-4 md:col-span-2">
            {check.result ? <CheckAnswer result={check.result} /> : <LastCheck check={connection.check} />}
            <CardFooter form={form} saveLabel="Save server" always={!connection.is_saved}>
              <CheckButton busy={check.busy} disabled={form.saving} onClick={() => void check.run('/settings/email/check', values)}>
                Check connection
              </CheckButton>
              {connection.is_saved && (
                <Button variant="ghost" icon={<Trash2 size={16} />} disabled={form.saving} onClick={() => void remove()}>
                  Remove
                </Button>
              )}
            </CardFooter>
          </div>
        )}
      </FormSection>
    </Form>
  );
}
