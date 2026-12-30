import type { Metadata } from 'next';
import { CampaignsPage } from '@/components/admin/email/campaign/campaigns-page';

export const metadata: Metadata = { title: 'Campaigns' };

export default function Page() {
  return <CampaignsPage />;
}
