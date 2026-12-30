import type { Metadata } from 'next';
import { SecurityOverviewPage } from '@/components/admin/security/overview/overview';

export const metadata: Metadata = { title: 'Security' };
export default function SecurityPage() {
  return <SecurityOverviewPage />;
}
