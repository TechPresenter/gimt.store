import type { Metadata } from 'next';
import { OrderPackingSlip } from '@/components/admin/ops/orders/print';

export const metadata: Metadata = { title: 'Packing slip' };
export default async function PackingSlipPage({ params }: { params: Promise<{ id: string }> }) {
  return <OrderPackingSlip id={Number((await params).id)} />;
}
