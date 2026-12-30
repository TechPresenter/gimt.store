import type { Metadata } from 'next';
import { SessionList } from '@/components/admin/security/sessions/session-list';

export const metadata: Metadata = { title: 'Active sessions' };
export default function SecuritySessionsPage() {
  return <SessionList />;
}
