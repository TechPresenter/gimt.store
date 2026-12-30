'use client';

import { useState } from 'react';
import { PasswordConfirm } from '@/components/admin/kit/password-confirm';
import { Alert } from '@/components/ui/alert';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { dateTime } from '@/lib/format';
import type { Backup } from '@/types/security';

const WORD = 'RESTORE';

interface RestoreDialogProps {
  backup: Backup;
  open: boolean;
  onClose: () => void;
  run: (proof: { password: string; confirm: string }) => Promise<{ restored_at: string }>;
  onDone: () => void;
}

export function RestoreDialog({ backup, open, onClose, run, onDone }: RestoreDialogProps) {
  const [word, setWord] = useState('');
  return (
    <PasswordConfirm
      open={open}
      onClose={onClose}
      title={`Go back to ${dateTime(backup.created_at)}?`}
      danger
      confirmLabel="Restore this backup"
      run={(password) => run({ password, confirm: word.trim() })}
      onDone={onDone}
      text={
        <div className="grid gap-3">
          <Alert tone="error" title="Everything newer is lost">
            Orders, payments, customers, products and settings go back to how they were then.
          </Alert>
          <ul className="grid list-disc gap-1 pl-5 text-sm">
            <li>A backup of the present state is made first.</li>
            <li>The shop is closed until it is done.</li>
            <li>Everybody else is signed out of the panel.</li>
          </ul>
        </div>
      }
    >
      {(fields) => (
        <Field label={`Type ${WORD} to go on`} error={fields.confirm} required>
          <Input value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} data-autofocus />
        </Field>
      )}
    </PasswordConfirm>
  );
}
