import type { Metadata } from 'next';
import { QuoteList } from '@/components/admin/ops/bulk/quote-list';

export const metadata: Metadata = { title: 'Bulk orders' };
export default function BulkOrdersPage() {
  return <QuoteList />;
}
