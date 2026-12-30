import type { Metadata } from 'next';
import { ReturnList } from '@/components/admin/ops/returns/return-list';

export const metadata: Metadata = { title: 'Returns' };
export default function ReturnsPage() {
  return <ReturnList />;
}
