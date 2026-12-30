import type { Metadata } from 'next';
import { PaymentsPage } from '@/components/admin/integrations/payments/payments-page';

export const metadata: Metadata = { title: 'Payment gateway' };
export default function PaymentSettingsPage() {
  return <PaymentsPage />;
}
