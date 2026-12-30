import type { Metadata } from 'next';
import { QuotePage } from '@/components/admin/ops/bulk/quote-desk';

export const metadata: Metadata = { title: 'Bulk order' };
export default async function BulkOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuotePage key={id} id={Number(id)} />;
}
