'use client';

import { LogOut } from 'lucide-react';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useLook } from '@/lib/admin/look/context';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import type { OwnProfile, OwnSecurity } from '@/types/security';
import { ErrorState } from '../kit/states';
import { LoginFrame } from '../look/login-frame';
import { PasswordForm } from './password-form';
import { TwoFactorSetup } from './two-factor-setup';

/** What has to be done before the panel opens, instead of any page of it. */
export function SetupPage({ must }: { must: NonNullable<OwnSecurity['must']> }) {
  const { look } = useLook();
  const { user, logout } = useAdmin();
  const toast = useToast();
  // Loads the panel as a whole: what was refused until now is asked for again.
  const goOn = () => location.reload();
  return (
    <main>
      <LoginFrame login={look.login} logo={look.logo}>
        <Card className="sm:p-7!">
          <h1 className="text-center text-xl font-bold tracking-[-0.01em] text-ink-950">{must === 'password' ? 'Choose a new password' : 'Set up two-factor sign-in'}</h1>
          <p className="mt-1.5 mb-5 text-center text-balance">{must === 'password' ? 'Your password has to be changed before you go on.' : `It is required for your role, ${user.role_label}.`}</p>
          {must === 'password' ? <NewPassword onDone={goOn} /> : <TwoFactorSetup onDone={goOn} />}
          <Button variant="ghost" full className="mt-5" icon={<LogOut size={16} />} onClick={() => void logout().catch((error: unknown) => toast.error(errorMessage(error)))}>
            Log out
          </Button>
        </Card>
      </LoginFrame>
    </main>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const { data, error, reload } = useAdminData<OwnProfile>('/profile');
  if (error) return <ErrorState compact message={error.message} onRetry={reload} />;
  if (!data) return <Skeleton className="h-72 rounded-xl" />;
  return <PasswordForm email={data.email} rule={data.password_rule} min={data.password_min} onDone={onDone} />;
}
