'use client';

import { useRef, useState, type FormEvent } from 'react';
import type { User } from '@/types/api';
import { PasswordRules } from '@/components/auth/password-rules';
import { useAuth } from '@/components/providers/auth';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input, PasswordInput } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { api } from '@/lib/api-client';
import { normalizePhone } from '@/lib/phone';
import { useSubmit } from '@/lib/use-api';
import { useFocusInvalid } from '@/lib/use-fields';
import { isPassword, isPhone, isRequired, validate } from '@/lib/validation';
import { AccountHeading } from './account-shell';
import { VerifyNotice } from './overview-view';

function DetailsForm({ user, offersWhatsApp }: { user: User; offersWhatsApp: boolean }) {
  const { setUser } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState({ name: user.name, phone: user.phone ?? '' });
  const [consents, setConsents] = useState({ marketing_opt_in: user.marketing_opt_in, whatsapp_opt_in: user.whatsapp_opt_in, whatsapp_marketing_opt_in: user.whatsapp_marketing_opt_in });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useSubmit(
    () => api.patch<User>('/account', { name: values.name.trim(), phone: normalizePhone(values.phone), ...consents }),
    (next) => {
      setUser(next);
      toast.success('Your details are saved');
    },
  );
  const form = useRef<HTMLFormElement>(null);
  useFocusInvalid(form, errors, save.error);
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validate(values, { name: isRequired('your name'), phone: isPhone });
    setErrors(found);
    if (!Object.keys(found).length) void save.run();
  }
  const fieldErrors = { ...save.fields, ...errors };
  const consent = (name: keyof typeof consents) => ({ checked: consents[name], onChange: (e: { target: { checked: boolean } }) => setConsents({ ...consents, [name]: e.target.checked }) });
  return (
    <form ref={form} onSubmit={onSubmit} noValidate className="space-y-4">
      {save.error && !Object.keys(save.fields).length && <Alert tone="error">{save.error.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={fieldErrors.name} required>
          <Input name="name" autoComplete="name" maxLength={120} value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} />
        </Field>
        <Field label="Mobile number" error={fieldErrors.phone} required>
          <PhoneInput name="phone" value={values.phone} onChange={(e) => setValues({ ...values, phone: e.target.value })} />
        </Field>
      </div>
      <Field label="E-mail address" hint="To change your e-mail address, please contact us." aside={user.email_verified ? <Badge tone="mint">Confirmed</Badge> : <Badge tone="amber">Not confirmed</Badge>}>
        <Input value={user.email} disabled readOnly />
      </Field>
      <fieldset>
        <legend className="text-[13px] font-semibold text-ink-900">Messages from us</legend>
        <Checkbox label="Send me offers and exam updates by e-mail" {...consent('marketing_opt_in')} />
        {(offersWhatsApp || user.whatsapp_opt_in) && <Checkbox label="Send me updates about my orders on WhatsApp" {...consent('whatsapp_opt_in')} />}
        {(offersWhatsApp || user.whatsapp_marketing_opt_in) && <Checkbox label="Send me offers and reminders on WhatsApp" {...consent('whatsapp_marketing_opt_in')} />}
      </fieldset>
      <Button type="submit" loading={save.pending}>
        Save details
      </Button>
    </form>
  );
}

function PasswordForm({ email }: { email: string }) {
  const toast = useToast();
  const [values, setValues] = useState({ current_password: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useSubmit(
    () => api.post<{ message: string }>('/account/password', values),
    ({ message }) => {
      setValues({ current_password: '', password: '' });
      toast.success(message);
    },
  );
  const form = useRef<HTMLFormElement>(null);
  useFocusInvalid(form, errors, save.error);
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validate(values, { current_password: isRequired('your current password'), password: isPassword });
    setErrors(found);
    if (!Object.keys(found).length) void save.run();
  }
  const fieldErrors = { ...save.fields, ...errors };
  return (
    <form ref={form} onSubmit={onSubmit} noValidate className="space-y-4">
      {save.error && !Object.keys(save.fields).length && <Alert tone="error">{save.error.message}</Alert>}
      {/* Lets password managers know which account the new password belongs to. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Current password" error={fieldErrors.current_password} required>
          <PasswordInput name="current_password" autoComplete="current-password" value={values.current_password} onChange={(e) => setValues({ ...values, current_password: e.target.value })} />
        </Field>
        <div>
          <Field label="New password" error={fieldErrors.password} required>
            <PasswordInput name="password" autoComplete="new-password" maxLength={128} value={values.password} onChange={(e) => setValues({ ...values, password: e.target.value })} />
          </Field>
          <PasswordRules password={values.password} />
        </div>
      </div>
      <Button type="submit" loading={save.pending}>
        Change password
      </Button>
    </form>
  );
}

/** @param offersWhatsApp the store can send WhatsApp messages. A yes given earlier can always be taken back. */
export function ProfileView({ offersWhatsApp }: { offersWhatsApp: boolean }) {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      <AccountHeading title="Profile and password" />
      <div className="space-y-5">
        {!user.email_verified && <VerifyNotice email={user.email} />}
        <Card>
          <CardHeader title="Your details" />
          <DetailsForm user={user} offersWhatsApp={offersWhatsApp} />
        </Card>
        <Card>
          <CardHeader title="Password" description="Changing it signs you out on your other devices." />
          <PasswordForm email={user.email} />
        </Card>
      </div>
    </>
  );
}
