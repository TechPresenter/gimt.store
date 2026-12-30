import type { Metadata } from 'next';
import { ReportsPage } from '@/components/admin/analytics/reports/reports-page';

export const metadata: Metadata = { title: 'Custom reports' };

export default function AnalyticsReportsPage() {
  return <ReportsPage />;
}
