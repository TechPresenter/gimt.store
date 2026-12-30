'use client';

import { useId, useState, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { useAdmin } from '@/lib/admin/session';
import { useSubmit } from '@/lib/use-api';

interface PasswordConfirmProps<T> {
  open: boolean;
  onClose: () => void;
  title: string;
  text?: ReactNode;
  /** Name the action: "Turn off". */
  confirmLabel: string;
  danger?: boolean;
  /** Further fields; the parent holds their values and shows their errors from `fields`. */
  children?: (fields: Record<string, string>) => ReactNode;
  run: (password: string) => Promise<T>;
  onDone: (answer: T) => void;
}

/** Question before something that needs the own password again. A wrong one is shown at the field. */
export function PasswordConfirm<T>({ open, onClose, title, ...form }: PasswordConfirmProps<T>) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <Form {...form} onClose={onClose} />
    </Modal>
  );
}

function Form<T>({ onClose, text, confirmLabel, danger, children, run, onDone }: Omit<PasswordConfirmProps<T>, 'open' | 'title'>) {
  const id = useId();
  const { user } = useAdmin();
  const [password, setPassword] = useState('');
  const save = useSubmit(
    () => run(password),
    (answer: T) => {
      onDone(answer);
      onClose();
    },
  );
  return (
    <form
      id={id}
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (password) void save.run();
      }}
    >
      {text && <div>{text}</div>}
      {save.error && !Object.keys(save.fields).length && <Alert tone="error">{save.error.message}</Alert>}
      {children?.(save.fields)}
      <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />
      <Field label="Your password" error={save.fields.password} required>
        <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} data-autofocus />
      </Field>
      <div className="flex justify-end gap-2.5">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={save.pending} disabled={!password}>
          {confirmLabel}
        </Button>
      </div>
    </form>
  );
}
