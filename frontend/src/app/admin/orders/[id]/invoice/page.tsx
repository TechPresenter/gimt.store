import type { Metadata } from 'next';
import { OrderInvoice } from '@/components/admin/ops/orders/print';

export const metadata: Metadata = { title: 'Invoice' };
export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  return <OrderInvoice id={Number((await params).id)} />;
}
