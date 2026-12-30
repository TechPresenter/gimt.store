import type { Metadata } from 'next';
import { PageDetail } from '@/components/admin/analytics/pages/page-detail';

export const metadata: Metadata = { title: 'One page' };

export default function AnalyticsPageDetailPage() {
  return <PageDetail />;
}
