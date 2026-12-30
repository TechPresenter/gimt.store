import type { Metadata } from 'next';
import { MethodList } from '@/components/admin/ops/shipping/method-list';

export const metadata: Metadata = { title: 'Delivery methods' };
export default function MethodsPage() {
  return <MethodList />;
}
