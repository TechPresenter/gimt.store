'use client';

import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { Alert } from '@/components/ui/alert';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { EmergencyState } from '@/types/security';
import { PanelLock } from './panel-lock';
import { ShopCard } from './shop-card';
import { SignOutCard } from './sign-out-card';

const PATH = '/security/emergency';

export function SiteControl() {
  const isSuper = useAdmin().user.role === 'super_admin';
  const control = useAdminData<EmergencyState>(PATH);
  const fetchAgain = async () => control.setData(await adminApi.get<EmergencyState>(PATH));
  return (
    <>
      <PageHeader title="Site control" />
      <Loaded of={control}>
        {(state) => (
          <div className="grid gap-4">
            {!isSuper && <Alert>What looks pale you cannot change. Please ask a Super Admin.</Alert>}
            <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
              <ShopCard state={state} isSuper={isSuper} onChanged={fetchAgain} onFailed={control.reload} />
              <div className="grid min-w-0 gap-4 md:max-xl:grid-cols-2">
                <SignOutCard state={state} isSuper={isSuper} onChange={control.setData} />
                <PanelLock lockdown={state.lockdown} isSuper={isSuper} onChange={control.setData} />
              </div>
            </div>
          </div>
        )}
      </Loaded>
    </>
  );
}
