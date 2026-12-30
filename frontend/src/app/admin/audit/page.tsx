import type { Metadata } from 'next';
import { AuditList } from '@/components/admin/ops/settings/audit-list';

export const metadata: Metadata = { title: 'Audit log' };
export default function AuditPage() {
  return <AuditList />;
}
