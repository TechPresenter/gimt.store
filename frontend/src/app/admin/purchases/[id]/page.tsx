import type { Metadata } from 'next';
import { PurchaseDetail } from '@/components/admin/catalog/stock/purchase-form';

export const metadata: Metadata = { title: 'Purchase' };

export default async function PurchasePage({ params }: { params: Promise<{ id: string }> }) {
  return <PurchaseDetail id={(await params).id} />;
}
