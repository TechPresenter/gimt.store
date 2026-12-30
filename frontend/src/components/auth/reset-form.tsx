'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/providers/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/input';
import { api } from '@/lib/api-client';
import { routes } from '@/lib/urls';
import { useSubmit } from '@/lib/use-api';
import { useFields, useFocusInvalid } from '@/lib/use-fields';
import { isPassword } from '@/lib/validation';
import { PasswordRules } from './password-rules';

export function ResetForm({ token }: { token: string }) {
  const { refresh } = useAuth();
  const { form, ready, values, text } = useFields({ password: '' });
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const submit = useSubmit(
    () => api.post<{ message: string }>('/auth/reset-password', { token, ...values }),
    (result) => {
      setDone(result.message);
      // The server ended every session of this account, maybe the one in this browser.
      void refresh();
    },
  );
  useFocusInvalid(form, error, submit.error);

  if (done) {
    return (
      <div className="space-y-5">
        <Alert tone="success" title="All set">
          {done}
        </Alert>
        <Button href={routes.login} size="lg" full>
          Sign in
        </Button>
      </div>
    );
  }
  if (!token || submit.fields.token) {
    return (
      <div className="space-y-5">
        <Alert tone="error" title="This link does not work any more">
          {submit.fields.token ?? 'The link is incomplete.'} Request a new one and use it within an hour.
        </Alert>
        <Button href={routes.forgotPassword} size="lg" full>
          Request a new link
        </Button>
      </div>
    );
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const problem = isPassword(values.password);
    setError(problem);
    if (!problem) void submit.run();
  }
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate className="space-y-4">
      {submit.error && !submit.fields.password && <Alert tone="error">{submit.error.message}</Alert>}
      <div>
        <Field label="New password" error={error ?? submit.fields.password} required>
          <PasswordInput {...text('password')} autoComplete="new-password" maxLength={128} />
        </Field>
        <PasswordRules password={values.password} />
      </div>
      <Button type="submit" size="lg" full disabled={!ready} loading={submit.pending}>
        Save new password
      </Button>
      <p className="text-center text-[13px] text-ink-500">You will be signed out on all devices.</p>
    </form>
  );
}
