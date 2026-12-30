'use client';

import { PageHeader } from '@/components/admin/kit/page-header';
import { Loaded } from '@/components/admin/kit/states';
import { useIsSuperAdmin } from '@/components/admin/integrations/parts';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { AnalyticsSettings } from '@/types/analytics';
import { DeleteCard } from './delete-card';
import { PlacesFile } from './places-file';
import { PrivacyCard } from './privacy-card';
import { RulesForm } from './rules-form';
import { StoredCard } from './stored-card';

export function SettingsPage() {
  const settings = useAdminData<AnalyticsSettings>('/analytics/settings');
  const isSuper = useIsSuperAdmin();
  return (
    <>
      <PageHeader title="Counting" />
      <Loaded of={settings}>
        {(data) => (
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_25rem]">
            <div className="grid min-w-0 gap-4">
              <RulesForm settings={data} onSaved={settings.setData} />
              <PlacesFile file={data.location} onChange={settings.setData} />
            </div>
            <div className="grid min-w-0 gap-4">
              <StoredCard stored={data.stored} />
              <PrivacyCard settings={data} />
              {isSuper && <DeleteCard stored={data.stored} onDeleted={settings.setData} />}
            </div>
          </div>
        )}
      </Loaded>
    </>
  );
}
