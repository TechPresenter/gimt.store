import type { Metadata } from 'next';
import { PincodeList } from '@/components/admin/ops/shipping/pincode-list';

export const metadata: Metadata = { title: 'Pincodes' };
export default function PincodesPage() {
  return <PincodeList />;
}
