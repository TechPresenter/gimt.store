'use client';

import { KeyRound, LockKeyhole, Mail, ShieldCheck, Timer } from 'lucide-react';
import type { SyntheticEvent } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Form, FormField, FormSection, SaveBar, SwitchField } from '@/components/admin/kit/form';
import { Hint } from '@/components/admin/kit/hint';
import { NumberInput } from '@/components/admin/kit/inputs';
import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { adminApi } from '@/lib/admin/api';
import { useAdmin, useSession } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminForm, type AdminForm } from '@/lib/admin/use-admin-form';
import { number } from '@/lib/format';
import type { AdminRole } from '@/types/admin';
import type { SecurityPerson, SecurityPolicy, SecurityUsers } from '@/types/security';
import { effectsOf } from './effects';

type Values = Omit<SecurityPolicy, 'limits' | 'roles' | 'mail_ready'>;
type Limits = SecurityPolicy['limits'];

const valuesOf = ({ limits: _, roles: __, mail_ready: ___, ...values }: SecurityPolicy): Values => values;

export function PolicyPage() {
  const policy = useAdminData<SecurityPolicy>('/security/policy');
  const people = useAdminData<SecurityUsers>('/security/users').data?.people;
  return (
    <>
      <PageHeader title="Sign-in policy" />
      <Loaded of={policy}>{(data) => <PolicyForm policy={data} people={people} onSaved={policy.setData} />}</Loaded>
    </>
  );
}

const outside = (value: number | null, [min, max]: Limits[keyof Limits]) => value === null || value < min || value > max;

function PolicyForm({ policy, people, onSaved }: { policy: SecurityPolicy; people?: SecurityPerson[]; onSaved: (policy: SecurityPolicy) => void }) {
  const { limits, roles, mail_ready } = policy;
  const { me, refresh } = useSession();
  const canEdit = useAdmin().can('staff', 'edit');
  const confirm = useConfirm();
  const check = (values: Values) =>
    Object.fromEntries(
      Object.entries(limits)
        .filter(([name, limit]) => outside(values[name as keyof Limits], limit))
        .map(([name, [min, max]]) => [name, `Enter a number from ${number(min)} to ${number(max)}.`]),
    );
  const form = useAdminForm<Values, SecurityPolicy>({
    initial: valuesOf(policy),
    save: (values) => adminApi.put<SecurityPolicy>('/security/policy', values),
    savedMessage: 'Policy saved',
    check,
    onSaved: (answer) => {
      onSaved(answer);
      form.reset(valuesOf(answer));
      // Shows at once what the new rules ask of the person who saved them.
      refresh();
    },
  });

  async function submit(event?: SyntheticEvent) {
    event?.preventDefault();
    const effects = Object.keys(check(form.values)).length ? [] : effectsOf(policy, form.values, { roles, people: people ?? [], me });
    const agreed =
      !effects.length ||
      (await confirm({
        title: 'Save these rules?',
        text: (
          <ul className="grid list-disc gap-1.5 pl-5">
            {effects.map((effect) => (
              <li key={effect}>{effect}</li>
            ))}
          </ul>
        ),
        confirmLabel: 'Save rules',
      }));
    if (agreed) await form.submit();
  }

  const amount = (name: keyof Limits, label: string, unit: string, { zero, help }: { zero?: string; help?: string } = {}) => {
    const [min, max] = limits[name];
    return (
      <FormField form={form} name={name} label={label} required aside={help && <span className="flex h-4 items-center self-center"><Hint label={label} text={help} /></span>} hint={zero && min === 0 ? `0 = ${zero}, at most ${number(max)}` : `${number(min)} to ${number(max)}`}>
        {(f) => <NumberInput {...f} unit={unit} />}
      </FormField>
    );
  };

  return (
    <Form form={{ ...form, submit }}>
      {!canEdit && <Alert className="mb-4">You can look at these rules, but not change them.</Alert>}
      {/* The margin keeps a focused field with an error clear of the save bar. */}
      <fieldset disabled={!canEdit} className="grid min-w-0 gap-4 lg:grid-cols-2 [&_input]:scroll-my-28">
        <FormSection title="Failed sign-ins" icon={LockKeyhole}>
          <div className="grid gap-4 sm:grid-cols-2">
            {amount('attempts', 'Lock an account after', 'wrong tries', { help: 'Counted for one account from one network, so that a stranger cannot lock your team out from somewhere else.' })}
            {amount('lock_minutes', 'Locked for', 'minutes')}
          </div>
          <SwitchField form={form} name="block_address" label="Block an address for an hour after 20 failed sign-ins within an hour" />
        </FormSection>
        <FormSection title="Session" icon={Timer}>
          <div className="grid gap-4 sm:grid-cols-2">
            {amount('idle_minutes', 'Sign out without activity after', 'minutes')}
            {amount('max_devices', 'Devices at once per person', 'devices', { zero: 'no limit', help: 'When somebody signs in on one more device, the oldest one is signed out.' })}
          </div>
        </FormSection>
        <FormSection title="Passwords" icon={KeyRound} className="lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3">
            {amount('password_min', 'Shortest password', 'characters', { help: 'Counts for new passwords. The ones in use keep working.' })}
            {amount('password_history', 'Old passwords that cannot be used again', 'passwords', { zero: 'all allowed' })}
            {amount('password_days', 'New password needed after', 'days', { zero: 'never', help: 'A long password that nobody else knows is safer than one that changes often. Leave this at 0 unless a rule of your organisation asks for it.' })}
          </div>
        </FormSection>
        <FormSection title="Second step" icon={ShieldCheck} className="lg:col-span-2">
          <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
            <RoleSwitches form={form} roles={roles} people={people} />
            <div className="grid content-start gap-5">
              {amount('trust_days', 'A trusted computer skips the code for', 'days', { zero: 'never', help: 'When signing in, a person can choose to trust the computer. A stolen password alone still does not work anywhere else.' })}
              <div>
                <SwitchField
                  form={form}
                  name="email_codes"
                  label="Codes by e-mail after the password"
                  hint={mail_ready ? 'For people without an authenticator app, and as a spare way. An app is safer.' : 'Needs an e-mail server, so that codes can arrive.'}
                  disabled={!mail_ready && !form.values.email_codes}
                />
                {!mail_ready && (
                  <Button size="sm" variant="outline" href="/admin/settings/email" icon={<Mail size={15} />} className="mt-2.5 ml-14">
                    E-mail server
                  </Button>
                )}
              </div>
              <SwitchField form={form} name="otp_login" label="Sign in with an e-mail OTP, without a password" hint={form.values.email_codes ? 'Off while codes by e-mail follow the password.' : undefined} disabled={form.values.email_codes} />
            </div>
          </div>
        </FormSection>
      </fieldset>
      {canEdit && <SaveBar form={form} />}
    </Form>
  );
}

function RoleSwitches({ form, roles, people }: { form: AdminForm<Values>; roles: SecurityPolicy['roles']; people?: SecurityPerson[] }) {
  const chosen = form.values.two_factor_roles;
  const change = (role: AdminRole, on: boolean) => form.set('two_factor_roles', roles.map(({ key }) => key).filter((key) => (key === role ? on : chosen.includes(key))));
  const used = (label: string) => {
    const inRole = people?.filter((person) => person.role_label === label && person.status === 'active');
    return inRole?.length ? `${number(inRole.filter((person) => person.two_factor).length)} of ${number(inRole.length)} use it` : undefined;
  };
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-[13px] font-semibold text-ink-900">Roles that must use two-factor</legend>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {roles.map(({ key, label }) => (
          <Switch key={key} label={label} hint={used(label)} checked={chosen.includes(key)} onChange={(on) => change(key, on)} disabled={form.saving} />
        ))}
      </div>
      {form.errors.two_factor_roles && (
        <p role="alert" className="mt-2 text-[13px] font-medium text-rose">
          {form.errors.two_factor_roles}
        </p>
      )}
    </fieldset>
  );
}
