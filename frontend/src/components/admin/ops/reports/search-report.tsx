'use client';

import { ExternalLink, Search } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable } from '@/components/admin/kit/data-table';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdmin } from '@/lib/admin/session';
import { number } from '@/lib/format';
import { routes } from '@/lib/urls';
import type { SearchReport as Report } from '@/types/admin';
import { ReportPage } from './report-page';

export function SearchReport() {
  const { can } = useAdmin();
  return (
    <ReportPage<Report> title="Search terms" path="/reports/search" file="search-terms">
      {({ data }) => (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <ChartCard title="Searched but found nothing" flush>
            <DataTable
              caption="Searches without a result"
              rows={data.no_result_terms}
              rowKey={(row) => row.term}
              columns={[
                { key: 'term', header: 'Search', phone: 'title', cell: (row) => <span className="font-medium break-words">{row.term}</span> },
                { key: 'hits', header: 'Times', align: 'right', cell: (row) => <b className="font-semibold">{number(row.hits)}</b> },
                ...(can('products', 'edit')
                  ? [
                      {
                        key: 'add',
                        header: '',
                        align: 'right' as const,
                        cell: () => (
                          <Button href="/admin/products/new" size="sm" variant="outline">
                            Add product
                          </Button>
                        ),
                      },
                    ]
                  : []),
              ]}
              empty={<EmptyState compact icon={<Search />} title="Every search found something" text="Nobody left the search without a result in this period." />}
            />
          </ChartCard>
          <ChartCard title="Most searched" flush>
            <DataTable
              caption="Most searched terms"
              rows={data.top_terms}
              rowKey={(row) => row.term}
              columns={[
                {
                  key: 'term',
                  header: 'Search',
                  phone: 'title',
                  cell: (row) => (
                    <a href={routes.search(row.term)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium hover:text-brand-700 hover:underline">
                      {row.term} <ExternalLink size={13} aria-hidden className="text-ink-500" />
                    </a>
                  ),
                },
                { key: 'hits', header: 'Times', align: 'right', cell: (row) => <b className="font-semibold">{number(row.hits)}</b> },
                { key: 'results', header: 'Products found', align: 'right', cell: (row) => (row.results ? number(row.results) : <TonePill tone="rose">None</TonePill>) },
              ]}
              empty={<EmptyState compact icon={<Search />} title="No searches in this period" />}
            />
          </ChartCard>
        </div>
      )}
    </ReportPage>
  );
}
