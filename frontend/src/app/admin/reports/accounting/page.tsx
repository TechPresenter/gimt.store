import type { Metadata } from 'next';
import { AccountingReport } from '@/components/admin/ops/reports/accounting-report';

export const metadata: Metadata = { title: 'Profit and loss' };
export default function AccountingReportPage() {
  return <AccountingReport />;
}
