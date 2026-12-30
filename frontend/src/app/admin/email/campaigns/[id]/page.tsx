import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CampaignPage } from '@/components/admin/email/campaign/campaign-page';

export const metadata: Metadata = { title: 'Campaign' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id < 1) notFound();
  return <CampaignPage id={id} />;
}
