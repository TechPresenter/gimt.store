import type { Metadata } from 'next';
import { PayoutList } from '@/components/admin/ops/payments/payout-list';

export const metadata: Metadata = { title: 'Vendor payouts' };
export default function PayoutsPage() {
  return <PayoutList />;
}
