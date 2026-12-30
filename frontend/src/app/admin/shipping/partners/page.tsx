import type { Metadata } from 'next';
import { PartnersPage } from '@/components/admin/integrations/couriers/partners-page';

export const metadata: Metadata = { title: 'Shipping partners' };
export default function ShippingPartnersPage() {
  return <PartnersPage />;
}
