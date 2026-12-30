'use client';

import { LoginForm } from '@/components/auth/login-form';
import { RegisterForm } from '@/components/auth/register-form';
import { useFeature } from '@/components/providers/features';
import { Alert } from '@/components/ui/alert';
import { TabList, TabPanel, Tabs } from '@/components/ui/tabs';

/** Sign in or register without leaving checkout. The server moves the guest cart into the account. */
export function AccountStep() {
  const canSignIn = useFeature('sign_in').isOn;
  const canRegister = useFeature('registration').isOn;
  if (!canSignIn) return <Alert title="Signing in is closed for the moment">You can order as soon as it is open again. Please try again later.</Alert>;
  if (!canRegister) return <LoginForm submitLabel="Sign in and continue" />;
  return (
    <Tabs defaultValue="new">
      <TabList
        look="underline"
        label="Account"
        tabs={[
          { value: 'new', label: 'I am new here' },
          { value: 'member', label: 'I have an account' },
        ]}
      />
      <TabPanel value="new" className="pt-5">
        <RegisterForm submitLabel="Create account and continue" />
      </TabPanel>
      <TabPanel value="member" className="pt-5">
        <div className="max-w-md">
          <LoginForm submitLabel="Sign in and continue" />
        </div>
      </TabPanel>
    </Tabs>
  );
}
