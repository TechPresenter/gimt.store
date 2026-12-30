import type { Metadata } from 'next';
import { OverviewPage } from '@/components/admin/analytics/overview/overview-page';

export const metadata: Metadata = { title: 'Website analytics' };

export default function AnalyticsOverviewPage() {
  return <OverviewPage />;
}
