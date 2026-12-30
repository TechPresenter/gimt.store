'use client';

import { useRef, useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useSubmit } from '@/lib/use-api';
import { useFocusInvalid } from '@/lib/use-fields';
import { isRequired, validate } from '@/lib/validation';

interface PasswordFormProps {
  email: string;
  /** Rule of the server in words, and its shortest length. */
  rule: string;
  min: number;
  onDone: () => void;
}

const EMPTY = { current_password: '', password: '', repeat: '' };

export function PasswordForm({ email, rule, min, onDone }: PasswordFormProps) {
  const toast = useToast();
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(EMPTY);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const save = useSubmit(
    () => adminApi.post('/password', { current_password: values.current_password, password: values.password }),
    () => {
      toast.success('Your password was changed. Other devices were signed out.');
      setValues(EMPTY);
      onDone();
    },
  );
  const errors = { ...save.fields, ...problems };
  useFocusInvalid(form, save.error, problems);
  const bind = (name: keyof typeof values) => ({ value: values[name], onChange: (e: { target: { value: string } }) => setValues({ ...values, [name]: e.target.value }) });

  return (
    <form
      ref={form}
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const found = validate(values, {
          current_password: isRequired('your current password'),
          password: (value) => (value.length >= min ? null : `Use at least ${min} characters.`),
          repeat: (value) => (value === values.password ? null : 'The two passwords are not the same.'),
        });
        setProblems(found);
        save.reset();
        if (!Object.keys(found).length) void save.run();
      }}
    >
      {save.error && !Object.keys(save.fields).length && <Alert tone="error">{save.error.message}</Alert>}
      {/* Lets password managers update the right entry. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <Field label="Current password" error={errors.current_password} required>
        <PasswordInput {...bind('current_password')} />
      </Field>
      <Field label="New password" error={errors.password} hint={rule} required>
        <PasswordInput {...bind('password')} autoComplete="new-password" />
      </Field>
      <Field label="Repeat the new password" error={errors.repeat} required>
        <PasswordInput {...bind('repeat')} autoComplete="new-password" />
      </Field>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" loading={save.pending}>
          Change password
        </Button>
        <p className="text-[13px] text-ink-500">Your other devices are signed out.</p>
      </div>
    </form>
  );
}
