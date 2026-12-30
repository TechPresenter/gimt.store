'use client';

import { Mail } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input, PasswordInput } from '@/components/ui/input';
import { SmartLink } from '@/components/ui/smart-link';
import { useSession } from '@/lib/admin/session';
import { api } from '@/lib/api-client';
import { routes } from '@/lib/urls';
import { useSubmit } from '@/lib/use-api';
import { useFields } from '@/lib/use-fields';
import { isEmail, isRequired, validate } from '@/lib/validation';
import type { SignInAnswer } from '@/types/security';

interface PasswordStepProps {
  email: string;
  /** Why the second step came back to this one. */
  refusal?: string;
  /** Keeps what was typed for the other way to sign in. */
  onEmail: (email: string) => void;
  onAnswer: (answer: SignInAnswer, email: string) => void;
}

export function PasswordStep({ email, refusal, onEmail, onAnswer }: PasswordStepProps) {
  const { me, notice } = useSession();
  const { form, ready, values, text } = useFields({ email, password: '' });
  const [problems, setProblems] = useState<Record<string, string>>({});
  const login = useSubmit(() => api.post<SignInAnswer>('/admin/login', values), (answer) => onAnswer(answer, values.email));
  const errors = { ...login.fields, ...problems };
  const message = login.error ? !Object.keys(login.fields).length && login.error.message : !login.pending && refusal;

  return (
    <form
      ref={form}
      method="post"
      noValidate
      className="mt-6 grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const found = validate(values, { email: isEmail, password: isRequired('your password') });
        setProblems(found);
        if (!Object.keys(found).length) void login.run();
      }}
    >
      {message ? <Alert tone="error">{message}</Alert> : notice && !login.error && <Alert>{notice}</Alert>}
      <Field label="E-mail" error={errors.email} required>
        <Input {...text('email')} onBlur={() => onEmail(values.email)} type="email" autoComplete="username" autoFocus={!email} leading={<Mail size={17} />} />
      </Field>
      <Field
        label="Password"
        error={errors.password}
        required
        aside={
          <SmartLink href={routes.forgotPassword} className="text-[13px] font-medium text-brand-700 hover:underline">
            Forgot password?
          </SmartLink>
        }
      >
        <PasswordInput {...text('password')} autoFocus={!!email} />
      </Field>
      <Button type="submit" size="lg" full disabled={!ready} loading={login.pending || !!me}>
        Sign in
      </Button>
    </form>
  );
}
