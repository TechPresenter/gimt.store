import type { Metadata } from 'next';
import { StaffList } from '@/components/admin/ops/settings/staff-list';

export const metadata: Metadata = { title: 'Staff' };
export default function StaffPage() {
  return <StaffList />;
}
