import type { Metadata } from 'next';
import { CustomerPage } from '@/components/admin/ops/customers/customer-page';

export const metadata: Metadata = { title: 'Customer' };
export default async function AdminCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CustomerPage key={id} id={Number(id)} />;
}
