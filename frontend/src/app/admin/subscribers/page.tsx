import type { Metadata } from 'next';
import { SubscriberList } from '@/components/admin/ops/customers/subscriber-list';

export const metadata: Metadata = { title: 'Subscribers' };
export default function SubscribersPage() {
  return <SubscriberList />;
}
