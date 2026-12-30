'use client';

import { CircleCheck, CircleX, Info, Power, TriangleAlert } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/overlay';
import { adminApi } from '@/lib/admin/api';
import { allSteps, problemsOf, type Spot } from '@/lib/admin/email/flow';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import { plural } from '@/lib/format';
import type { EmailOverview, EmailRules, Flow } from '@/types/email';
import { useWhatsAppTemplates } from '../form/pickers';

interface ActivateDialogProps {
  open: boolean;
  onClose: () => void;
  /** As saved. */
  flow: Flow;
  onActivated: (flow: Flow) => void;
  onFix: (spot: Spot) => void;
}

export const ActivateDialog = ({ open, onClose, ...props }: ActivateDialogProps) => (
  <Modal open={open} onClose={onClose} title="Switch this flow on?" description="A last check, then it works by itself around the clock.">
    <Checks {...props} onClose={onClose} />
  </Modal>
);

const LOOKS = {
  ok: { icon: CircleCheck, className: 'text-mint-ink' },
  info: { icon: Info, className: 'text-brand-700' },
  warning: { icon: TriangleAlert, className: 'text-amber-ink' },
  error: { icon: CircleX, className: 'text-rose-ink' },
} as const;

function Check({ look, title, children, action }: { look: keyof typeof LOOKS; title: string; children?: ReactNode; action?: ReactNode }) {
  const { icon: Glyph, className } = LOOKS[look];
  return (
    <li className="flex items-start gap-3 py-3">
      <Glyph size={20} aria-hidden className={`mt-0.5 shrink-0 ${className}`} />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-ink-900">{title}</p>
        {children && <div className="text-[13px] text-ink-600">{children}</div>}
      </div>
      {action}
    </li>
  );
}

function Checks({ flow, onActivated, onFix, onClose }: Omit<ActivateDialogProps, 'open'>) {
  const overview = useAdminData<EmailOverview>('/email/overview').data;
  const rules = useAdminData<EmailRules>('/email/rules').data;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const steps = allSteps(flow.doc.steps);
  const mails = steps.filter((step) => step.type === 'email');
  const offers = mails.filter((step) => step.settings.purpose === 'marketing').length;
  const problems = Object.entries(problemsOf(flow.doc, flow.problems));
  const hasWhatsApp = steps.some((step) => step.type === 'whatsapp');

  async function activate() {
    setBusy(true);
    setError(null);
    try {
      onActivated(await adminApi.post<Flow>(`/email/flows/${flow.id}/activate`));
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  }

  return (
    <>
      <ul className="-mt-2 divide-y divide-line">
        {problems.length ? (
          problems.map(([spot, messages]) => (
            <Check key={spot} look="error" title={Object.values(messages)[0] ?? ''} action={<Button size="sm" variant="outline" onClick={() => onFix(spot)}>Fix</Button>} />
          ))
        ) : (
          <Check look="ok" title="The plan is complete">{plural(steps.length, 'step')}, {plural(mails.length, 'mail')}</Check>
        )}
        {mails.length > 0 && overview && (overview.is_delivering ? <Check look="ok" title="A mail server is connected">Mails leave as {overview.sender.name}, {overview.sender.email}</Check> : (
          <Check look="warning" title="No mail server is connected" action={<Button size="sm" variant="outline" href="/admin/settings/email">Connect</Button>}>The flow can run, but its mails only land in a folder of the shop.</Check>
        ))}
        {hasWhatsApp && <WhatsAppCheck />}
        {offers > 0 && <Check look="info" title={`${offers === mails.length ? 'Its mails go' : `${plural(offers, 'mail')} of ${mails.length} ${offers === 1 ? 'goes' : 'go'}`} only to people who agreed to offers`}>Everybody else stays in the flow, but does not get {offers === 1 ? 'this mail' : 'these mails'}.{rules?.quiet && ` Between ${rules.quiet_from} and ${rules.quiet_to} offers wait.`}{rules && ` At most ${rules.weekly_cap} a week per person.`}</Check>}
        <Check look="info" title="It begins with what happens from now on">Orders, carts and sign-ups from before do not start it.</Check>
      </ul>
      {error && <Alert tone="error" className="mt-2">{error}</Alert>}
      <div className="mt-4 flex justify-end gap-3">
        <Button variant="outline" onClick={onClose} disabled={busy}>Not yet</Button>
        <Button icon={<Power size={17} />} loading={busy} disabled={problems.length > 0} onClick={() => void activate()}>Switch on</Button>
      </div>
    </>
  );
}

function WhatsAppCheck() {
  const { error, loading } = useWhatsAppTemplates();
  if (loading) return null;
  return error ? (
    <Check look="warning" title="WhatsApp is not ready" action={<Button size="sm" variant="outline" href="/admin/whatsapp">Connect</Button>}>{error.status === 409 ? 'Snapkio is not connected, so these messages are left out.' : error.message}</Check>
  ) : (
    <Check look="ok" title="WhatsApp is connected">Messages go only to people who agreed to them.</Check>
  );
}
