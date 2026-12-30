'use client';

import { Mail } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useSession } from '@/lib/admin/session';
import { api } from '@/lib/api-client';
import { useSubmit } from '@/lib/use-api';
import { useFields } from '@/lib/use-fields';
import { isEmail, validate } from '@/lib/validation';
import type { SignInStep } from '@/types/security';

interface OtpStepProps {
  email: string;
  /** Why the code came back to this step. */
  refusal?: string;
  /** false = this shop cannot send e-mail yet. */
  isReady: boolean;
  /** Keeps what was typed for the other way to sign in. */
  onEmail: (email: string) => void;
  onAnswer: (answer: SignInStep, email: string) => void;
}

/** Asks for a code by e-mail in place of the password. */
export function OtpStep({ email, refusal, isReady, onEmail, onAnswer }: OtpStepProps) {
  const { me } = useSession();
  const { form, ready, values, text } = useFields({ email });
  const [problems, setProblems] = useState<Record<string, string>>({});
  const send = useSubmit(() => api.post<SignInStep>('/admin/login/otp', values), (answer) => onAnswer(answer, values.email));
  const errors = { ...send.fields, ...problems };
  const message = send.error ? !Object.keys(send.fields).length && send.error.message : !send.pending && refusal;

  return (
    <form
      ref={form}
      method="post"
      noValidate
      className="mt-6 grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const found = validate(values, { email: isEmail });
        setProblems(found);
        if (!Object.keys(found).length) void send.run();
      }}
    >
      {!isReady ? <Alert>E-mail is not set up yet. Sign in with your password.</Alert> : message && <Alert tone="error">{message}</Alert>}
      <Field label="E-mail" error={errors.email} required>
        <Input {...text('email')} onBlur={() => onEmail(values.email)} type="email" autoComplete="username" disabled={!isReady} leading={<Mail size={17} />} />
      </Field>
      <Button type="submit" size="lg" full disabled={!ready || !isReady} loading={send.pending || !!me}>
        Send OTP
      </Button>
    </form>
  );
}
