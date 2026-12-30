import type { Metadata } from 'next';
import { PagesPage } from '@/components/admin/analytics/pages/pages-page';

export const metadata: Metadata = { title: 'Visited pages' };

export default function AnalyticsPagesPage() {
  return <PagesPage />;
}
