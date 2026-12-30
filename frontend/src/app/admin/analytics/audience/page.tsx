import type { Metadata } from 'next';
import { AudiencePage } from '@/components/admin/analytics/audience/audience-page';

export const metadata: Metadata = { title: 'Audience' };

export default function AnalyticsAudiencePage() {
  return <AudiencePage />;
}
