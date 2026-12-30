import type { Metadata } from 'next';
import { ConversionsPage } from '@/components/admin/analytics/conversions/conversions-page';

export const metadata: Metadata = { title: 'Conversions' };

export default function AnalyticsConversionsPage() {
  return <ConversionsPage />;
}
