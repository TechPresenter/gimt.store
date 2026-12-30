import type { Metadata } from 'next';
import { TaxReport } from '@/components/admin/ops/reports/tax-report';

export const metadata: Metadata = { title: 'GST report' };
export default function TaxReportPage() {
  return <TaxReport />;
}
