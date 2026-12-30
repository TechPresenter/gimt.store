'use client';

import { Send } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { ApiError, errorMessage } from '@/lib/api-client';
import type { MailTestInput } from '@/types/email';

interface TestDialogProps {
  open: boolean;
  onClose: () => void;
  mail: Omit<MailTestInput, 'to'>;
}

export const TestDialog = ({ open, onClose, mail }: TestDialogProps) => (
  <Modal open={open} onClose={onClose} title="Send a test mail" description="You get the mail exactly as it looks now. Changes need not be saved first." size="sm">
    <TestForm mail={mail} />
  </Modal>
);

function TestForm({ mail }: Pick<TestDialogProps, 'mail'>) {
  const { user } = useAdmin();
  const [to, setTo] = useState(user.email);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  async function send() {
    setBusy(true);
    setResult(null);
    try {
      const { message } = await adminApi.post<{ message: string }>('/email/test', { ...mail, to: to.trim() });
      setResult({ tone: 'success', text: message });
    } catch (error) {
      const fields = error instanceof ApiError ? Object.values(error.fields) : [];
      setResult({ tone: 'error', text: fields.length ? [...new Set(fields)].join(' ') : errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <Field label="Send it to" required>
        <Input data-autofocus type="email" value={to} onChange={(e) => setTo(e.target.value)} />
      </Field>
      {result && <Alert tone={result.tone}>{result.text}</Alert>}
      <Button type="submit" loading={busy} disabled={!to.trim()} icon={<Send size={16} />}>
        Send test mail
      </Button>
      <p className="text-[13px] text-ink-500">Open it on your phone and on a computer. Links in the test work, only “unsubscribe” does nothing.</p>
    </form>
  );
}
