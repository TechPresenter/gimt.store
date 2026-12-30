import type { Metadata } from 'next';
import { SourcesPage } from '@/components/admin/analytics/sources/sources-page';

export const metadata: Metadata = { title: 'Traffic sources' };

export default function AnalyticsSourcesPage() {
  return <SourcesPage />;
}
