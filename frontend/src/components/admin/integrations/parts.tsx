'use client';

import { KeyRound, PlugZap, Webhook } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Binding } from '@/components/admin/kit/form';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { PasswordInput } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import type { AdminForm } from '@/lib/admin/use-admin-form';
import { ApiError, errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { CheckResult, Connection } from '@/types/admin';

/** Keys and passwords belong to super admins, whatever else a role may change. */
export const useIsSuperAdmin = () => useAdmin().user.role === 'super_admin';

export const KeysNote = ({ className }: { className?: string }) => <Alert className={className}>You can look at these settings. Only a Super Admin can see hints of the keys, change them or check them.</Alert>;

/** Above settings somebody may see but not change. */
export const LookOnly = ({ className }: { className?: string }) => (useAdmin().can('settings', 'edit') ? null : <Alert className={className}>You can look at the settings. Only a Super Admin can change them.</Alert>);

/** For keys and passwords: shows only that one is saved and its last four characters, never the key itself. */
export function SecretInput({ value, onChange, disabled, stored, ending }: Binding<string> & { stored: boolean; ending: string | null }) {
  return <PasswordInput autoComplete="new-password" spellCheck={false} value={value} disabled={disabled} placeholder={stored ? `Saved: ••••••••${ending ?? ''}` : undefined} onChange={(e) => onChange(e.target.value)} />;
}
export const keepHint = (isSuper: boolean) => (isSuper ? 'One is saved. Leave this empty to keep it.' : 'One is saved.');

export function ConnectionPill({ connection: { source, is_saved, check } }: { connection: Connection }) {
  if (source === 'none') return <TonePill tone="gray">{is_saved ? 'Switched off' : 'Not connected'}</TonePill>;
  if (source === 'env') return <TonePill tone="blue">From the server file</TonePill>;
  if (!check) return <TonePill tone="blue">Saved</TonePill>;
  return check.ok ? <TonePill tone="mint">Connected</TonePill> : <TonePill tone="rose">Needs attention</TonePill>;
}

/** Runs a "check" or "test" button. The result stays on screen, because it often says what to change. */
export function useCheck<T extends CheckResult = CheckResult>() {
  const [result, setResult] = useState<(CheckResult & Partial<T>) | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(path: string, body?: unknown) {
    setBusy(true);
    setResult(null);
    try {
      // Actions that fail with an error status answer without `ok`.
      setResult({ ok: true, ...(await adminApi.post<Pick<CheckResult, 'message'> & Partial<T>>(path, body)) });
    } catch (error) {
      const fields = error instanceof ApiError ? Object.values(error.fields) : [];
      setResult({ ok: false, message: fields.length ? fields.join(' ') : errorMessage(error) } as CheckResult & Partial<T>);
    } finally {
      setBusy(false);
    }
  }
  return { result, busy, run, clear: () => setResult(null) };
}

/** Keys are checked as soon as they are saved, so that the page says whether they work. `reload` brings the answer. */
export const checkSaved = ({ source }: Connection, path: string, body: object, reload: () => void) => {
  if (source === 'panel') void adminApi.post(path, body).then(reload, reload);
};

export const CheckAnswer = ({ result, className }: { result: CheckResult | null; className?: string }) =>
  result && (
    <Alert tone={result.ok ? 'success' : 'error'} className={className}>
      {result.message}
    </Alert>
  );

/** What the last check of the saved keys found. */
export const LastCheck = ({ check }: { check: Connection['check'] }) =>
  check && (
    <p className={cn('text-[13px]', check.ok ? 'text-ink-500' : 'font-medium text-rose')}>
      Checked {timeAgo(check.at)}: {check.message}
    </p>
  );

export const CheckButton = ({ busy, disabled, onClick, children }: { busy: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) => (
  <Button variant="outline" icon={<PlugZap size={16} />} loading={busy} disabled={disabled} onClick={onClick}>
    {children}
  </Button>
);

/** Save and Discard at the end of a card; pages with several forms cannot share one SaveBar. */
export function CardFooter<T extends object>({ form, saveLabel = 'Save', always, children }: { form: AdminForm<T>; saveLabel?: string; always?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
      {children}
      <div className="ml-auto flex items-center gap-2.5">
        {form.dirty && (
          <Button variant="ghost" onClick={() => form.reset()} disabled={form.saving}>
            Discard
          </Button>
        )}
        <Button type="submit" loading={form.saving} disabled={!form.dirty && !always}>
          {saveLabel}
        </Button>
      </div>
    </div>
  );
}

/** "Where do I find the key?" in a few steps. */
export function Guide({ title, steps, children }: { title: string; steps: ReactNode[]; children?: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} icon={<KeyRound size={20} />} />
      <ol className="grid gap-3 text-sm">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3">
            <span aria-hidden className="mt-px flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[13px] font-bold text-brand-700">
              {i + 1}
            </span>
            <span className="min-w-0 pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
      {children && <div className="mt-4 border-t border-line pt-3 text-[13px] text-ink-500">{children}</div>}
    </Card>
  );
}

/** Link to the page of another company. */
export const Outside = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-brand-700 underline underline-offset-2">
    {children}
  </a>
);

/** A text to paste somewhere else. */
export const CopyText = ({ text, label }: { text: string; label: string }) => (
  <div className="flex items-start justify-between gap-2 rounded-xl border border-line bg-soft py-1.5 pr-1.5 pl-3">
    <code className="min-w-0 py-1 text-[13px] break-all text-ink-900">{text}</code>
    <CopyButton text={text} label={label} className="shrink-0" />
  </div>
);

interface WebhookCardProps {
  service: string;
  webhook: { url: string; is_reachable: boolean; refused_at: string | null };
  /** For a service that sends a token of the shop with every notification. */
  token?: string;
  /** What arrived last. */
  last: ReactNode;
  children: ReactNode;
}

/** Address for notifications of a service, and whether they arrive. */
export function WebhookCard({ service, webhook: { url, is_reachable, refused_at }, token, last, children }: WebhookCardProps) {
  return (
    <Card>
      <CardHeader title="Webhook address" description={children} icon={<Webhook size={20} />} />
      <div className="grid gap-3">
        <CopyText text={url} label="Copy" />
        {token && (
          <div>
            <p className="mb-1 text-[13px] text-ink-500">Token</p>
            <CopyText text={token} label="Copy" />
          </div>
        )}
        {!is_reachable && (
          <Alert tone="warning">
            {service} cannot reach this address yet: it only calls a store that is online with https. It starts working by itself when the store runs on its real domain.
          </Alert>
        )}
        <div className="text-sm">
          <p className="text-[13px] text-ink-500">Last notification</p>
          <div className="mt-0.5 text-ink-900">{last}</div>
        </div>
        {refused_at && (
          <p className="text-[13px] font-medium text-rose">
            A notification with a wrong signature or token was refused {timeAgo(refused_at)}. If you have just changed a key, secret or token, compare it with {service} again.
          </p>
        )}
      </div>
    </Card>
  );
}
