'use client';

import { Check } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { cn } from '@/lib/cn';
import { useSubmit } from '@/lib/use-api';
import type { RecoveryCodes as Codes, TwoFactorSetup as Setup } from '@/types/security';
import { CodeInput, isCode } from './code-input';
import { QrImage } from './qr-image';
import { RecoveryCodes } from './recovery-codes';

const STEPS = ['Password', 'App', 'Recovery codes'];

function Progress({ step }: { step: number }) {
  return (
    <ol aria-label="Steps" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
      {STEPS.map((label, i) => (
        <li key={label} aria-current={i === step ? 'step' : undefined} className={cn('flex items-center gap-2', i === step ? 'font-semibold text-ink-950' : 'text-ink-500')}>
          <span className={cn('flex size-6 items-center justify-center rounded-full text-xs font-semibold', i <= step ? 'bg-linear-135 from-active to-active-to text-on-active' : 'bg-track text-ink-600')}>{i < step ? <Check size={14} aria-label="Done" /> : i + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

interface TwoFactorSetupProps {
  /** It is on from here on; the recovery codes are still on screen. */
  onTurnedOn?: () => void;
  onDone: () => void;
  onCancel?: () => void;
}

/** Turns the second step on: own password, authenticator app, recovery codes. */
export function TwoFactorSetup({ onTurnedOn, onDone, onCancel }: TwoFactorSetupProps) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  return (
    <div className="grid gap-5">
      <Progress step={codes ? 2 : setup ? 1 : 0} />
      {codes ? (
        <RecoveryCodes codes={codes} onDone={onDone} />
      ) : setup ? (
        <App
          setup={setup}
          onBack={() => setSetup(null)}
          onCodes={(next) => {
            setCodes(next);
            onTurnedOn?.();
          }}
        />
      ) : (
        <Start onStart={setSetup} onCancel={onCancel} />
      )}
    </div>
  );
}

function Start({ onStart, onCancel }: { onStart: (setup: Setup) => void; onCancel?: () => void }) {
  const { user } = useAdmin();
  const [password, setPassword] = useState('');
  const start = useSubmit(() => adminApi.post<Setup>('/profile/two-factor/start', { password }), onStart);
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (password) void start.run();
      }}
    >
      <p>You need an authenticator app on your phone, for example Google Authenticator or Microsoft Authenticator.</p>
      {start.error && !start.fields.password && <Alert tone="error">{start.error.message}</Alert>}
      <input type="text" name="username" autoComplete="username" value={user.email} readOnly hidden />
      <Field label="Your password" error={start.fields.password} required>
        <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
      </Field>
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" loading={start.pending} disabled={!password}>
          Continue
        </Button>
        {onCancel && (
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

function App({ setup, onCodes, onBack }: { setup: Setup; onCodes: (codes: string[]) => void; onBack: () => void }) {
  const [code, setCode] = useState('');
  const confirm = useSubmit((entered: string) => adminApi.post<Codes>('/profile/two-factor/confirm', { code: entered }), ({ codes }) => onCodes(codes));
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (isCode(code)) void confirm.run(code);
      }}
    >
      <p>Scan this picture with the app. It then shows a code of 6 digits.</p>
      <QrImage text={setup.uri} label="QR code for the authenticator app" />
      <div>
        <p className="text-[13px] font-semibold text-ink-900">Or type this key into the app</p>
        <div className="flex flex-wrap items-center gap-x-4">
          <span className="min-w-0 font-mono text-[15px] break-words text-ink-950">{setup.secret}</span>
          <CopyButton text={setup.secret.replaceAll(' ', '')} label="Copy" className="-ml-2" />
        </div>
      </div>
      {confirm.error && !confirm.fields.code && <Alert tone="error">{confirm.error.message}</Alert>}
      <Field label="Code from the app" error={confirm.fields.code} required className="max-w-xs">
        <CodeInput value={code} onChange={setCode} onComplete={(entered) => void confirm.run(entered)} pending={confirm.pending} refusal={confirm.error} autoFocus />
      </Field>
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" loading={confirm.pending} disabled={!isCode(code)}>
          Turn on
        </Button>
        <Button variant="outline" onClick={onBack} disabled={confirm.pending}>
          Back
        </Button>
      </div>
    </form>
  );
}
