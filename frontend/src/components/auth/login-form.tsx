'use client';

import { Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/providers/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input, PasswordInput } from '@/components/ui/input';
import { SmartLink } from '@/components/ui/smart-link';
import { routes } from '@/lib/urls';
import { useSubmit } from '@/lib/use-api';
import { useFields, useFocusInvalid } from '@/lib/use-fields';
import { isEmail, isRequired, validate } from '@/lib/validation';

/** Signs in; the page around it reacts to the new auth state. */
export function LoginForm({ submitLabel = 'Sign in' }: { submitLabel?: string }) {
  const { login } = useAuth();
  const { form, ready, values, text, tick } = useFields({ email: '', password: '', remember: true });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = useSubmit(login);
  useFocusInvalid(form, errors, submit.error);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validate(values, { email: isEmail, password: isRequired('your password') });
    setErrors(found);
    if (!Object.keys(found).length) void submit.run({ ...values, email: values.email.trim() });
  }
  const fieldErrors = { ...submit.fields, ...errors };

  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate className="space-y-4">
      {submit.error && !Object.keys(submit.fields).length && <Alert tone="error">{submit.error.message}</Alert>}
      <Field label="E-mail address" error={fieldErrors.email} required>
        <Input {...text('email')} type="email" inputMode="email" autoComplete="username" leading={<Mail size={17} />} />
      </Field>
      <Field
        label="Password"
        error={fieldErrors.password}
        required
        aside={
          <SmartLink href={routes.forgotPassword} className="text-[13px] font-semibold text-brand-700 hover:underline">
            Forgot password?
          </SmartLink>
        }
      >
        <PasswordInput {...text('password')} autoComplete="current-password" />
      </Field>
      <Checkbox label="Keep me signed in on this device" {...tick('remember')} />
      <Button type="submit" size="lg" full disabled={!ready} loading={submit.pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
