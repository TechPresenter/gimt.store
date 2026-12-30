'use client';

import { BellRing } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/providers/toast';
import { Switch } from '@/components/ui/choice';
import { adminApi } from '@/lib/admin/api';
import { errorMessage } from '@/lib/api-client';
import type { OwnProfile } from '@/types/security';
import { ChartCard } from '../kit/chart-card';
import { useProfile } from './profile-frame';

export function Notifications() {
  const { profile, setProfile } = useProfile();
  const toast = useToast();
  const [pending, setPending] = useState(false);

  async function save(new_device: boolean) {
    setPending(true);
    try {
      setProfile(await adminApi.patch<OwnProfile>('/profile', { notify: { new_device } }));
      toast.success(new_device ? `E-mails go to ${profile.email}` : 'You get no more e-mails about new devices');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <ChartCard title="Notifications" icon={<BellRing />}>
      <Switch label="E-mail me about a sign-in on a new device" hint={profile.email} checked={profile.notify.new_device} disabled={pending} onChange={(on) => void save(on)} />
    </ChartCard>
  );
}
