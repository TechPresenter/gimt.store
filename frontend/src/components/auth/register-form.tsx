'use client';

import { Mail, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/providers/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input, PasswordInput } from '@/components/ui/input';
import { PhoneInput } from '@/components/ui/phone-input';
import { SmartLink } from '@/components/ui/smart-link';
import { normalizePhone } from '@/lib/phone';
import { routes } from '@/lib/urls';
import { useSubmit } from '@/lib/use-api';
import { useFields, useFocusInvalid } from '@/lib/use-fields';
import { isEmail, isPassword, isPhone, isRequired, validate } from '@/lib/validation';
import { PasswordRules } from './password-rules';

/** Creates an account and signs in; the page around it reacts to the new auth state. */
export function RegisterForm({ submitLabel = 'Create account' }: { submitLabel?: string }) {
  const { register } = useAuth();
  const { form, ready, values, text, tick } = useFields({ name: '', email: '', phone: '', password: '', marketing_opt_in: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = useSubmit(register);
  useFocusInvalid(form, errors, submit.error);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validate(values, { name: isRequired('your name'), email: isEmail, phone: isPhone, password: isPassword });
    setErrors(found);
    if (Object.keys(found).length) return;
    void submit.run({ ...values, name: values.name.trim(), email: values.email.trim(), phone: normalizePhone(values.phone) });
  }
  const fieldErrors = { ...submit.fields, ...errors };

  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate className="space-y-4">
      {submit.error && !Object.keys(submit.fields).length && <Alert tone="error">{submit.error.message}</Alert>}
      <Field label="Full name" error={fieldErrors.name} required>
        <Input {...text('name')} autoComplete="name" maxLength={120} leading={<User size={17} />} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="E-mail address" error={fieldErrors.email} required>
          <Input {...text('email')} type="email" inputMode="email" autoComplete="email" leading={<Mail size={17} />} />
        </Field>
        <Field label="Mobile number" error={fieldErrors.phone} required>
          <PhoneInput {...text('phone')} />
        </Field>
      </div>
      <div>
        <Field label="Password" error={fieldErrors.password} required>
          <PasswordInput {...text('password')} autoComplete="new-password" maxLength={128} />
        </Field>
        <PasswordRules password={values.password} />
      </div>
      <Checkbox label="Send me offers and exam updates by e-mail" {...tick('marketing_opt_in')} />
      <Button type="submit" size="lg" full disabled={!ready} loading={submit.pending}>
        {submitLabel}
      </Button>
      <p className="text-center text-xs text-ink-500">
        By creating an account you agree to our{' '}
        <SmartLink href={routes.terms} className="font-medium text-brand-700 hover:underline">
          terms
        </SmartLink>{' '}
        and{' '}
        <SmartLink href={routes.privacy} className="font-medium text-brand-700 hover:underline">
          privacy policy
        </SmartLink>
        .
      </p>
    </form>
  );
}
