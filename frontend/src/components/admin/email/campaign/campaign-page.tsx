'use client';

import { useAdminData } from '@/lib/admin/use-admin-data';
import { Loaded } from '@/components/admin/kit/states';
import type { Campaign } from '@/types/email';
import { CampaignEditor } from './campaign-editor';
import { CampaignReport } from './campaign-report';

/** A draft is edited; from the moment it is planned the same address shows how it goes. */
export function CampaignPage({ id }: { id: number }) {
  const campaign = useAdminData<Campaign>(`/email/campaigns/${id}`);
  return (
    <Loaded of={campaign} backHref="/admin/email/campaigns">
      {(data) => (data.status === 'draft' ? <CampaignEditor key={data.id} campaign={data} onChange={campaign.setData} /> : <CampaignReport campaign={data} onChange={campaign.setData} onRefresh={campaign.reloadQuietly} />)}
    </Loaded>
  );
}
