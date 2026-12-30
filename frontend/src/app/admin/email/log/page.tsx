import type { Metadata } from 'next';
import { LogPage } from '@/components/admin/email/log/log-page';

export const metadata: Metadata = { title: 'Delivery log' };

export default function Page() {
  return <LogPage />;
}
