import type { Metadata } from 'next';
import { LivePage } from '@/components/admin/analytics/live/live-page';

export const metadata: Metadata = { title: 'Real-time visitors' };

export default function AnalyticsLivePage() {
  return <LivePage />;
}
