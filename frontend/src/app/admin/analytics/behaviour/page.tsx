import type { Metadata } from 'next';
import { BehaviourPage } from '@/components/admin/analytics/behaviour/behaviour-page';

export const metadata: Metadata = { title: 'Behaviour' };

export default function AnalyticsBehaviourPage() {
  return <BehaviourPage />;
}
