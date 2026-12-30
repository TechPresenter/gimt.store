import type { Metadata } from 'next';
import { AddressPage } from '@/components/admin/security/addresses/address-page';

export const metadata: Metadata = { title: 'IP addresses' };
export default function AddressesPage() {
  return <AddressPage />;
}
