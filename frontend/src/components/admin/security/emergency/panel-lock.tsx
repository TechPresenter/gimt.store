'use client';

import { LockKeyhole, LockKeyholeOpen } from 'lucide-react';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { useConfirm } from '@/components/admin/kit/confirm';
import { PasswordConfirm } from '@/components/admin/kit/password-confirm';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { adminApi } from '@/lib/admin/api';
import { dateTime } from '@/lib/format';
import type { EmergencyState } from '@/types/security';

const LOCKDOWN = '/security/emergency/lockdown';

interface PanelLockProps {
  lockdown: EmergencyState['lockdown'];
  isSuper: boolean;
  onChange: (state: EmergencyState) => void;
}

export function PanelLock({ lockdown: { on, since, by }, isSuper, onChange }: PanelLockProps) {
  const confirm = useConfirm();
  const toast = useToast();
  const [isAsking, setAsking] = useState(false);
  const unlock = () =>
    confirm({
      title: 'Unlock the panel?',
      text: 'All colleagues can sign in again. Change the password of an account first if somebody else knew it.',
      confirmLabel: 'Unlock the panel',
      run: async () => {
        onChange(await adminApi.post<EmergencyState>(LOCKDOWN, { on: false }));
        toast.success('The panel is unlocked');
      },
    });
  const facts = [since && `Since ${dateTime(since)}`, by && `by ${by}`].filter(Boolean).join(' ');
  return (
    <ChartCard title="Lock the panel" icon={<LockKeyhole />} description={on && facts} action={<TonePill tone={on ? 'rose' : 'mint'}>{on ? 'Locked' : 'Not locked'}</TonePill>}>
      <ul className="mb-5 grid flex-1 list-disc content-start gap-1.5 pl-5 text-sm text-ink-900">
        <li>Everybody except Super Admins is signed out at once and cannot sign in.</li>
        <li>The shop is not affected.</li>
      </ul>
      {on ? (
        <Button className="self-start" icon={<LockKeyholeOpen size={17} />} disabled={!isSuper} onClick={() => void unlock()}>
          Unlock the panel
        </Button>
      ) : (
        <Button variant="danger" className="self-start" icon={<LockKeyhole size={17} />} disabled={!isSuper} onClick={() => setAsking(true)}>
          Lock the panel
        </Button>
      )}
      <PasswordConfirm
        open={isAsking}
        onClose={() => setAsking(false)}
        title="Lock the panel now?"
        text="All colleagues who are not Super Admins are signed out at once. Work that they have not saved is lost."
        confirmLabel="Lock the panel"
        danger
        run={(password) => adminApi.post<EmergencyState>(LOCKDOWN, { on: true, password })}
        onDone={(state) => {
          onChange(state);
          toast.success('The panel is locked');
        }}
      />
    </ChartCard>
  );
}
