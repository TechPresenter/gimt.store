'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';
import { adminNext, useSession } from '@/lib/admin/session';
import { useApi } from '@/lib/use-api';
import type { SignInAnswer, SignInOptions, SignInStep } from '@/types/security';
import { CodeStep } from './code-step';
import { OtpStep } from './otp-step';
import { PasswordStep } from './password-step';

const WAYS = [
  { value: 'password', label: 'Password' },
  { value: 'otp', label: 'E-mail OTP' },
];

export function LoginForm() {
  const router = useRouter();
  const { me, signIn } = useSession();
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<SignInStep | null>(null);
  const [refusal, setRefusal] = useState<string>();
  const [way, setWay] = useState('password');
  const { data: options, error } = useApi<SignInOptions>('/admin/login/options');
  const otp = error ? 'off' : options?.otp;
  // The password form stays the same one when the answer arrives late: something may be typed in already.
  const shown = otp === 'off' ? 'password' : way;

  // Also for staff who open this page while they are still signed in.
  useEffect(() => {
    if (me) router.replace(adminNext(new URLSearchParams(location.search).get('next')));
  }, [me, router]);

  function onAnswer(answer: SignInAnswer, from = email) {
    if (!('step' in answer)) return signIn(answer);
    setEmail(from);
    setStep(answer);
  }
  function change(next: string) {
    setWay(next);
    setRefusal(undefined);
  }
  const back = useCallback((message?: string) => {
    setStep(null);
    setRefusal(message);
  }, []);

  return (
    <Card className="sm:p-7!">
      <h1 className="text-center text-xl font-bold tracking-[-0.01em] text-ink-950">{step ? 'Enter your code' : 'Sign in to the admin panel'}</h1>
      {step ? (
        <CodeStep key={step.ticket} step={step} onAnswer={onAnswer} onBack={back} />
      ) : (
        <Tabs defaultValue="password" value={shown} onChange={change} className={otp === 'off' ? undefined : 'mt-5'}>
          {otp !== 'off' && <TabList label="How to sign in" look="switch" tabs={WAYS} />}
          <TabPanel value="password">{shown === 'password' && <PasswordStep email={email} refusal={refusal} onEmail={setEmail} onAnswer={onAnswer} />}</TabPanel>
          <TabPanel value="otp">{shown === 'otp' && <OtpStep email={email} refusal={refusal} isReady={otp !== 'no_mail'} onEmail={setEmail} onAnswer={onAnswer} />}</TabPanel>
        </Tabs>
      )}
    </Card>
  );
}
