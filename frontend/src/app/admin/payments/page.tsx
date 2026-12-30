import type { Metadata } from 'next';
import { PaymentList } from '@/components/admin/ops/payments/payment-list';

export const metadata: Metadata = { title: 'Payments' };
export default function PaymentsPage() {
  return <PaymentList />;
}
