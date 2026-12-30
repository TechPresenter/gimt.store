import type { Metadata } from 'next';
import { CustomerList } from '@/components/admin/ops/customers/customer-list';

export const metadata: Metadata = { title: 'Customers' };
export default function CustomersPage() {
  return <CustomerList />;
}
