'use client';

import { KeySquare, ShieldCheck, ShieldOff, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { date, plural } from '@/lib/format';
import type { OwnProfile, RecoveryCodes as Codes } from '@/types/security';
import { ChartCard } from '../kit/chart-card';
import { PasswordConfirm } from '../kit/password-confirm';
import { TonePill } from '../kit/status-pill';
import { useProfile } from './profile-frame';
import { RecoveryCodes } from './recovery-codes';
import { TwoFactorSetup } from './two-factor-setup';

/** With fewer left the page asks for new ones. */
const FEW_CODES = 3;

export function TwoFactor() {
  const { profile, setProfile, reload } = useProfile();
  const { refresh } = useAdmin();
  const toast = useToast();
  const [isSettingUp, setSettingUp] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [asking, setAsking] = useState<'codes' | 'off' | null>(null);
  const [code, setCode] = useState('');
  const { on, since, recovery_codes_left: left, required } = profile.two_factor;
  const close = () => setAsking(null);

  return (
    <ChartCard title="Two-factor sign-in" icon={<ShieldCheck />} description={on && since && `Since ${date(since)}`} action={<TonePill tone={on ? 'mint' : 'gray'}>{on ? 'On' : 'Off'}</TonePill>}>
      <div className="max-w-xl">
        {isSettingUp ? (
          <TwoFactorSetup
            onTurnedOn={reload}
            onDone={() => {
              setSettingUp(false);
              refresh();
              toast.success('Two-factor sign-in is on');
            }}
            onCancel={() => setSettingUp(false)}
          />
        ) : codes ? (
          <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />
        ) : on ? (
          <div className="grid gap-4">
            {left < FEW_CODES ? (
              <Alert tone="warning" title={left ? `Only ${plural(left, 'recovery code')} left` : 'No recovery codes left'}>
                Make new ones, so that you can sign in without your phone.
              </Alert>
            ) : (
              <p>{plural(left, 'recovery code')} left for signing in without your phone.</p>
            )}
            <div className="flex flex-wrap gap-2.5">
              <Button variant="outline" icon={<KeySquare size={16} />} onClick={() => setAsking('codes')}>
                New recovery codes
              </Button>
              <Button variant="outline" icon={<Smartphone size={16} />} onClick={() => setSettingUp(true)}>
                Use another phone
              </Button>
              {!required && (
                <Button variant="outline" icon={<ShieldOff size={16} />} onClick={() => setAsking('off')}>
                  Turn off
                </Button>
              )}
            </div>
            {required && <p className="text-[13px] text-ink-500">Your role requires it, so it cannot be turned off.</p>}
          </div>
        ) : (
          <div className="grid justify-items-start gap-4">
            <p>Besides your password, signing in then asks for a code from an app on your phone. Somebody who only knows your password cannot get in.</p>
            <Button icon={<ShieldCheck size={17} />} onClick={() => setSettingUp(true)}>
              Turn on
            </Button>
          </div>
        )}
      </div>

      <PasswordConfirm<Codes>
        open={asking === 'codes'}
        onClose={close}
        title="Make new recovery codes?"
        text="The codes you have now stop working."
        confirmLabel="Make new codes"
        run={(password) => adminApi.post('/profile/two-factor/recovery-codes', { password })}
        onDone={(answer) => {
          setCodes(answer.codes);
          reload();
        }}
      />
      <PasswordConfirm<OwnProfile>
        open={asking === 'off'}
        onClose={() => {
          close();
          setCode('');
        }}
        title="Turn off two-factor sign-in?"
        text="From then on your password alone is enough to sign in. Your recovery codes stop working."
        confirmLabel="Turn off"
        danger
        run={(password) => adminApi.post('/profile/two-factor/off', { password, code })}
        onDone={(next) => {
          setProfile(next);
          refresh();
          toast.success('Two-factor sign-in is off');
        }}
      >
        {(fields) => (
          <Field label="Code from the app, or a recovery code" error={fields.code} required>
            <Input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" spellCheck={false} data-autofocus />
          </Field>
        )}
      </PasswordConfirm>
    </ChartCard>
  );
}
