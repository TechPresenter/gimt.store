import type { Metadata } from 'next';
import { RolePage } from '@/components/admin/roles/role-page';

export const metadata: Metadata = { title: 'Roles & permissions' };
export default function RolesPage() {
  return <RolePage />;
}
