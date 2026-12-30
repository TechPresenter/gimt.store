'use client';

import { KeyRound } from 'lucide-react';
import { date } from '@/lib/format';
import { ChartCard } from '../kit/chart-card';
import { PasswordForm } from './password-form';
import { useProfile } from './profile-frame';

export function Password() {
  const { profile, reload } = useProfile();
  return (
    <ChartCard title="Password" icon={<KeyRound />} description={profile.password_changed_at && `Changed on ${date(profile.password_changed_at)}`}>
      <div className="max-w-md">
        <PasswordForm key={profile.password_changed_at} email={profile.email} rule={profile.password_rule} min={profile.password_min} onDone={reload} />
      </div>
    </ChartCard>
  );
}
