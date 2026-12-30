import type { Metadata } from 'next';
import { OverviewPage } from '@/components/admin/email/overview/overview-page';

export const metadata: Metadata = { title: 'E-mail overview' };

export default function Page() {
  return <OverviewPage />;
}
