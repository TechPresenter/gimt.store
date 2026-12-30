import type { Metadata } from 'next';
import { DealList } from '@/components/admin/ops/offers/deal-list';

export const metadata: Metadata = { title: 'Deals' };
export default function DealsPage() {
  return <DealList />;
}
