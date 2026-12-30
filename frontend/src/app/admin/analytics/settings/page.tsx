import type { Metadata } from 'next';
import { SettingsPage } from '@/components/admin/analytics/settings/settings-page';

export const metadata: Metadata = { title: 'Counting' };

export default function AnalyticsSettingsPage() {
  return <SettingsPage />;
}
