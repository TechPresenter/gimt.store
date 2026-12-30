import type { Metadata } from 'next';
import { SearchReport } from '@/components/admin/ops/reports/search-report';

export const metadata: Metadata = { title: 'Search terms' };
export default function SearchReportPage() {
  return <SearchReport />;
}
