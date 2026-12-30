'use client';

import { ArrowLeft, KeySquare, Mail, Smartphone, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CodeInput, isCode } from '@/components/admin/profile/code-input';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useSession } from '@/lib/admin/session';
import { api, type ApiError } from '@/lib/api-client';
import { plural } from '@/lib/format';
import { useSubmit } from '@/lib/use-api';
import type { SignInAnswer, SignInStep } from '@/types/security';

type Way = SignInStep['methods'][number];

const SEND_AGAIN = 60;
const WAYS: Record<Way, { label: string; change: string; icon: LucideIcon }> = {
  app: { label: 'Code from your authenticator app', change: 'Use the authenticator app', icon: Smartphone },
  email: { label: 'Code from the e-mail', change: 'Send a code by e-mail', icon: Mail },
  recovery: { label: 'Recovery code', change: 'Use a recovery code', icon: KeySquare },
};

/** The ticket is used up or too old, or this person may not come in: only the first step helps. */
const isOver = (error: ApiError) => !!error.fields.ticket || error.status === 403;

interface CodeStepProps {
  step: SignInStep;
  onAnswer: (answer: SignInAnswer) => void;
  /** With a message when the server asks for the first step again. */
  onBack: (message?: string) => void;
}

/** The code of the second step, or the one that stands in for the password. */
export function CodeStep({ step, onAnswer, onBack }: CodeStepProps) {
  const { me } = useSession();
  const [way, setWay] = useState<Way>(step.methods[0] ?? 'app');
  const [code, setCode] = useState('');
  const [trust, setTrust] = useState(false);
  const [sent, setSent] = useState<{ to: string; at: number } | null>(() => (step.sent_to ? { to: step.sent_to, at: Date.now() } : null));
  const login = useSubmit((entered: string) => api.post<SignInAnswer>('/admin/login/code', { ticket: step.ticket, code: entered, trust_device: trust }), onAnswer);
  const mail = useSubmit(() => api.post<{ sent_to: string }>('/admin/login/email-code', { ticket: step.ticket }), ({ sent_to }) => setSent({ to: sent_to, at: Date.now() }));
  const refusal = login.error ?? mail.error;

  const over = [login.error, mail.error].find((error) => error && isOver(error));
  useEffect(() => {
    if (over) onBack(over.message);
  }, [over, onBack]);

  const isAsked = useRef(!!step.sent_to);
  const sendMail = mail.run;
  useEffect(() => {
    if (way !== 'email' || isAsked.current) return;
    isAsked.current = true;
    void sendMail();
  }, [way, sendMail]);

  function change(next: Way) {
    setWay(next);
    setCode('');
    login.reset();
    mail.reset();
  }

  const entered = code.trim();
  const isReady = way === 'recovery' ? !!entered : isCode(code);
  return (
    <form
      noValidate
      className="mt-6 grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (isReady) void login.run(entered);
      }}
    >
      {refusal && !refusal.fields.code && <Alert tone="error">{refusal.message}</Alert>}
      {/* Above the field, because the sixth digit already sends the form. */}
      {step.trust_days > 0 && <Checkbox label={`Trust this computer for ${plural(step.trust_days, 'day')}`} checked={trust} disabled={login.pending} onChange={(e) => setTrust(e.target.checked)} />}
      <Field key={way} label={WAYS[way].label} hint={way === 'email' && sent && (step.sent_to ? `Sent to ${sent.to}, if it is a staff account` : `Sent to ${sent.to}`)} error={login.fields.code} required>
        {way === 'recovery' ? (
          <Input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} autoFocus />
        ) : (
          <CodeInput value={code} onChange={setCode} onComplete={(digits) => void login.run(digits)} pending={login.pending} refusal={login.error} autoFocus />
        )}
      </Field>
      <Button type="submit" size="lg" full loading={login.pending || !!me} disabled={!isReady}>
        Sign in
      </Button>
      <ul className="grid justify-items-center gap-0.5 border-t border-line pt-3">
        {way === 'email' && (
          <li>
            <SendAgain key={sent?.at} since={sent?.at ?? null} pending={mail.pending} onSend={() => void mail.run()} />
          </li>
        )}
        {step.methods
          .filter((other) => other !== way)
          .map((other) => {
            const { change: label, icon: Icon } = WAYS[other];
            return (
              <li key={other}>
                <Button variant="ghost" size="sm" icon={<Icon size={16} />} disabled={login.pending} onClick={() => change(other)}>
                  {label}
                </Button>
              </li>
            );
          })}
        <li>
          <Button variant="ghost" size="sm" icon={<ArrowLeft size={16} />} disabled={login.pending} onClick={() => onBack()}>
            Back
          </Button>
        </li>
      </ul>
    </form>
  );
}

function SendAgain({ since, pending, onSend }: { since: number | null; pending: boolean; onSend: () => void }) {
  const left = () => (since ? Math.max(0, SEND_AGAIN - Math.floor((Date.now() - since) / 1000)) : 0);
  const [wait, setWait] = useState(left);
  useEffect(() => {
    if (!since) return;
    const timer = setInterval(() => setWait(left()), 1000);
    return () => clearInterval(timer);
  }, [since]);
  return (
    <Button variant="ghost" size="sm" icon={<Mail size={16} />} loading={pending} disabled={wait > 0} onClick={onSend}>
      {pending ? 'Sending the e-mail' : wait ? `Send again in ${wait} s` : 'Send again'}
    </Button>
  );
}
