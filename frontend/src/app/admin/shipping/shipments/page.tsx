import type { Metadata } from 'next';
import { ShipmentList } from '@/components/admin/ops/shipping/shipment-list';

export const metadata: Metadata = { title: 'Shipments' };
export default function ShipmentsPage() {
  return <ShipmentList />;
}
