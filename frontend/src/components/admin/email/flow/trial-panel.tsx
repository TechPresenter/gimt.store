'use client';

import { CircleCheck, CircleSlash, FlaskConical, Mail, RotateCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Segmented } from '@/components/admin/design/controls/parts';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { OUTCOMES, allSteps, spanText, stepText, type Branch } from '@/lib/admin/email/flow';
import { mailIcon } from '@/lib/admin/email/icons';
import { useEmailSchema } from '@/lib/admin/email/schema';
import { ApiError, errorMessage } from '@/lib/api-client';
import { dateTime } from '@/lib/format';
import type { FlowDoc, FlowTrial } from '@/types/email';
import { MailFrame } from '../builder/frame';
import { PersonPicker, type Person } from '../builder/person-picker';

interface TrialPanelProps {
  open: boolean;
  onClose: () => void;
  doc: FlowDoc;
  /** Mistakes in the plan, by path. */
  onErrors: (fields: Record<string, string>) => void;
}

export const TrialPanel = ({ open, onClose, ...props }: TrialPanelProps) => (
  <SlideOver open={open} onClose={onClose} title="Test run" description="The whole flow in an instant. Nothing is sent, no coupon is made, nobody notices." wide>
    <Trial {...props} />
  </SlideOver>
);

const minutesBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 60_000);

function Trial({ doc, onErrors }: Pick<TrialPanelProps, 'doc' | 'onErrors'>) {
  const schema = useEmailSchema();
  const [person, setPerson] = useState<Person | null>(null);
  const [choices, setChoices] = useState<Record<string, Branch>>({});
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ trial: FlowTrial | null; error: string | null }>({ trial: null, error: null });
  const [mail, setMail] = useState<number | null>(null);
  const steps = allSteps(doc.steps);
  const key = JSON.stringify({ doc, email: person?.email, choices });

  useEffect(() => {
    let isCurrent = true;
    adminApi
      .post<FlowTrial>('/email/trial', JSON.parse(key))
      .then((trial) => isCurrent && setResult({ trial, error: null }))
      .catch((error: unknown) => {
        if (!isCurrent) return;
        const fields = error instanceof ApiError ? error.fields : {};
        onErrors(fields);
        setResult({ trial: null, error: Object.keys(fields).length ? 'Something in the plan is not filled in yet. Close this panel: the cards with a red line say what is missing.' : errorMessage(error) });
      });
    return () => {
      isCurrent = false;
    };
  }, [key, attempt, onErrors]);

  const { trial, error } = result;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-ink-600">As</span>
        <span className="rounded-xl border border-line"><PersonPicker label="Who goes through the flow" value={person} onChange={(next) => { setPerson(next); setChoices({}); setMail(null); }} /></span>
        <Button size="sm" variant="ghost" icon={<RotateCw size={15} />} onClick={() => setAttempt((n) => n + 1)}>Run again</Button>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {!trial && !error && <Skeleton className="h-80 rounded-2xl" />}
      {trial && (
        <>
          {!trial.may_enter && <Alert tone="warning" title="This person would not come in">The conditions at the start keep {person?.name ?? 'them'} out. Below you see what would happen otherwise.</Alert>}
          {trial.uses_example && person && <Alert>{person.name ?? person.email} has nothing yet that fits this start, so the mails show example data.</Alert>}
          <ol className="relative grid gap-3 before:absolute before:top-4 before:bottom-4 before:left-5 before:w-0.5 before:bg-panel-line">
            {trial.steps.map((entry, i) => {
              const step = steps.find((item) => item.id === entry.step_id);
              const own = schema.steps.find((item) => item.key === entry.type);
              const Glyph = mailIcon(own?.icon ?? '');
              const after = minutesBetween(trial.started_at, entry.at);
              const text = entry.mail?.subject ?? (entry.type === 'notify' ? entry.detail : step && stepText(step, schema));
              return (
                <li key={`${entry.step_id} ${i}`} className="relative flex gap-3">
                  <span aria-hidden className="z-1 flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-brand-700"><Glyph size={18} /></span>
                  <div className="min-w-0 flex-1 rounded-2xl border border-line bg-surface px-4 py-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className="text-sm font-semibold text-ink-900">{own?.label}</p>
                      <p className="text-xs text-ink-500">{after ? `after ${spanText(after)}` : 'at once'} · {dateTime(entry.at)}</p>
                    </div>
                    {text && <p className="text-[13px] text-ink-600 wrap-anywhere">{text}</p>}
                    {entry.type === 'condition' ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Segmented label="Way to try" value={entry.outcome === 'yes' ? 'yes' : 'no'} onChange={(way) => { setChoices((now) => ({ ...now, [entry.step_id]: way })); setMail(null); }} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
                        <span className="text-xs text-ink-500">{entry.is_assumed ? 'Assumed. Choose the other way to see it too.' : 'So it is for this person.'}</span>
                      </div>
                    ) : (
                      <p className="mt-1 flex items-start gap-1.5 text-[13px]">
                        {entry.outcome === 'skipped' ? <CircleSlash size={14} aria-hidden className="mt-0.5 shrink-0 text-amber-ink" /> : <CircleCheck size={14} aria-hidden className="mt-0.5 shrink-0 text-mint-ink" />}
                        <span>{entry.mail && entry.outcome === 'sent' ? 'Would be sent' : OUTCOMES[entry.outcome]}{entry.detail && entry.detail !== text && `: ${entry.detail}`}</span>
                      </p>
                    )}
                    {entry.mail && (
                      <>
                        <Button size="sm" variant="outline" className="mt-2" icon={<Mail size={15} />} aria-expanded={mail === i} onClick={() => setMail(mail === i ? null : i)}>{mail === i ? 'Hide the mail' : 'Look at the mail'}</Button>
                        {mail === i && <MailFrame html={entry.mail.html} title={entry.mail.subject} className="mt-3 rounded-xl border border-line" />}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="flex items-center gap-2 rounded-xl bg-brand-50 px-4 py-3 text-sm text-ink-900"><FlaskConical size={17} aria-hidden className="shrink-0 text-brand-700" /> The flow ends {minutesBetween(trial.started_at, trial.ended_at) ? `after ${spanText(minutesBetween(trial.started_at, trial.ended_at))}` : 'at once'}.</p>
        </>
      )}
    </div>
  );
}
