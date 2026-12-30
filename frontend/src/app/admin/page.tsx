import type { Metadata } from 'next';
import { Dashboard } from '@/components/admin/dashboard/dashboard';

export const metadata: Metadata = { title: { absolute: 'Dashboard | GIMT.Store Admin' } };

export default function DashboardPage() {
  return <Dashboard />;
}
