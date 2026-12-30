import type { Metadata } from 'next';
import { SalesReport } from '@/components/admin/ops/reports/sales-report';

export const metadata: Metadata = { title: 'Sales report' };
export default function SalesReportPage() {
  return <SalesReport />;
}
