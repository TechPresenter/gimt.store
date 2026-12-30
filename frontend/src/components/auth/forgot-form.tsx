'use client';

import { Mail, MailCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api-client';
import { useSubmit } from '@/lib/use-api';
import { useFields, useFocusInvalid } from '@/lib/use-fields';
import { isEmail } from '@/lib/validation';

export function ForgotForm() {
  const { form, ready, values, text } = useFields({ email: '' });
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const submit = useSubmit(
    () => api.post<{ message: string }>('/auth/forgot-password', { email: values.email.trim() }),
    (result) => setMessage(result.message),
  );
  useFocusInvalid(form, error, submit.error);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const problem = isEmail(values.email);
    setError(problem);
    if (!problem) void submit.run();
  }

  if (message) {
    return (
      <div role="status" className="text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-mint-soft text-mint">
          <MailCheck size={30} aria-hidden />
        </span>
        <h2 className="mt-4 text-lg">Check your inbox</h2>
        <p className="mt-1.5">{message}</p>
        <p className="mt-1.5 text-[13px] text-ink-500">The link works for one hour. Look in your spam folder if you cannot find it.</p>
        <Button variant="outline" className="mt-5" onClick={() => setMessage(null)}>
          Use another e-mail address
        </Button>
      </div>
    );
  }
  return (
    <form ref={form} method="post" onSubmit={onSubmit} noValidate className="space-y-4">
      {submit.error && !submit.fields.email && <Alert tone="error">{submit.error.message}</Alert>}
      <Field label="E-mail address" error={error ?? submit.fields.email} required>
        <Input {...text('email')} type="email" inputMode="email" autoComplete="username" leading={<Mail size={17} />} />
      </Field>
      <Button type="submit" size="lg" full disabled={!ready} loading={submit.pending}>
        Send reset link
      </Button>
    </form>
  );
}
