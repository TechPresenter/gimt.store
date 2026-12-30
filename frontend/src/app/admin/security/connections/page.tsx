import type { Metadata } from 'next';
import { ConnectionPage } from '@/components/admin/security/connections/connection-page';

export const metadata: Metadata = { title: 'Connections' };
export default function ConnectionsPage() {
  return <ConnectionPage />;
}
