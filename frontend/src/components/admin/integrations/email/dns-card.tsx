'use client';

import { CircleCheck, CircleX, Globe, Search, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { errorMessage, ApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import type { MailDnsReport } from '@/types/admin';
import { CopyText } from '../parts';
import { domainOf, isFreeMail } from './providers';

type DnsRecord = MailDnsReport['records'][number];

const LOOK: Record<DnsRecord['state'], [LucideIcon, string, string]> = {
  ok: [CircleCheck, 'text-mint', 'Fine'],
  warning: [TriangleAlert, 'text-amber-ink', 'Please check'],
  missing: [CircleX, 'text-rose', 'Missing'],
};

/** Three entries of the sender domain decide whether mails land in the inbox. */
export function DnsCard({ from }: { from: string }) {
  const [domain, setDomain] = useState(domainOf(from));
  const [selector, setSelector] = useState('');
  const [report, setReport] = useState<MailDnsReport | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const isFree = isFreeMail(domain.trim().toLowerCase());
  const needsName = report?.records.some((record) => record.key === 'dkim' && record.state !== 'ok') || selector !== '';

  async function look(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      setReport(await adminApi.get<MailDnsReport>('/settings/email/dns', { query: { domain: domain.trim(), selector: selector.trim() || undefined } }));
    } catch (error) {
      setErrors(error instanceof ApiError && Object.keys(error.fields).length ? error.fields : { domain: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Do your e-mails reach the inbox?" description="Looks for the three entries that Gmail and others expect" icon={<Globe size={20} />} />
      <form onSubmit={(e) => void look(e)} noValidate className="flex flex-wrap items-start gap-3">
        <Field label="Domain of the sender" error={errors.domain} className="flex-1 basis-56">
          <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="gimt.store" autoCapitalize="none" spellCheck={false} />
        </Field>
        {needsName && (
          <Field label="DKIM name (selector)" error={errors.selector} className="flex-1 basis-44">
            <Input value={selector} onChange={(e) => setSelector(e.target.value)} placeholder="Leave empty if unknown" autoCapitalize="none" spellCheck={false} />
          </Field>
        )}
        <Button type="submit" variant="outline" className="min-h-11 sm:mt-[25px]" icon={<Search size={16} />} loading={busy} disabled={isFree || !domain.trim()}>
          Look up
        </Button>
      </form>
      {isFree && <Alert className="mt-4">These entries belong to the owner of {domain.trim().toLowerCase()}, so you cannot change them. With an address of your own domain, such as orders@gimt.store, you can.</Alert>}
      {report && !isFree && (
        <ul className="mt-4 divide-y divide-line border-t border-line" aria-label={`Entries of ${report.domain}`}>
          {report.records.map((record) => (
            <Entry key={record.key} record={record} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function Entry({ record: { label, state, found, advice, record } }: { record: DnsRecord }) {
  const [Icon, color, name] = LOOK[state];
  return (
    <li className="flex items-start gap-3 py-4 last:pb-0">
      <Icon size={20} role="img" aria-label={name} className={cn('mt-0.5 shrink-0', color)} />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-ink-900">{label}</p>
        <p className="mt-0.5">{advice}</p>
        {found && <p className="mt-1.5 text-[13px] break-all text-ink-500">Found: {found}</p>}
        {record && (
          <div className="mt-3 grid gap-2">
            <p className="text-[13px]">
              Add an entry of the type <b className="font-semibold text-ink-900">{record.type}</b> with this name and value. Some providers want only the part of the name before your domain, or <b className="font-semibold text-ink-900">@</b> for the domain itself.
            </p>
            <CopyText text={record.name} label="Copy name" />
            <CopyText text={record.value} label="Copy value" />
          </div>
        )}
      </div>
    </li>
  );
}
