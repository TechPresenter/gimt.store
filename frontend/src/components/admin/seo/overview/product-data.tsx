'use client';

import { CircleCheck, FileText, FolderTree, Image as ImageIcon, PackageSearch, ScanBarcode, Type } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { cn } from '@/lib/cn';
import { number } from '@/lib/format';
import type { SeoHealth } from '@/types/seo';

type Issue = SeoHealth['issues'][number];
const FIRST = 8;

/** Section of the product editor where a problem is solved. */
const SECTION: Record<string, string> = { 'No description': 'basics', 'No image': 'pictures', 'No ISBN': 'book', 'Title longer than 70 characters': 'seo' };

const COLUMNS: AdminColumn<Issue>[] = [
  { key: 'name', header: 'Product', phone: 'title', cell: (issue) => <span className="font-semibold text-ink-900">{issue.name}</span> },
  {
    key: 'problems',
    header: 'What is missing',
    cell: (issue) => (
      <span className="flex flex-wrap gap-1.5">
        {issue.problems.map((problem) => (
          <TonePill key={problem} tone="amber">
            {problem}
          </TonePill>
        ))}
      </span>
    ),
  },
  {
    key: 'fix',
    header: '',
    align: 'right',
    cell: (issue) => (
      <Button variant="outline" size="sm" href={`/admin/products/${issue.product_id}#${SECTION[issue.problems[0] ?? ''] ?? 'basics'}`} aria-label={`Open ${issue.name}`}>
        Open
      </Button>
    ),
  },
];

/** Product data that search results need. Read straight from the catalog, so it is always up to date. */
export function ProductData() {
  const health = useAdminData<SeoHealth>('/seo/health');
  const [showsAll, setShowsAll] = useState(false);
  const count = health.data?.issues.length ?? 0;
  return (
    <ChartCard
      id="product-data"
      title="Product data"
      icon={<PackageSearch />}
      help="What Google shows of a product comes from these fields."
      className="mt-4"
      flush
      footer={
        count > FIRST && (
          <Button variant="ghost" size="sm" className="-my-1.5 -ml-3" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
            {showsAll ? 'Show fewer' : `Show ${number(count)} products`}
          </Button>
        )
      }
    >
      <Loaded of={health}>
        {(data) => (
          <>
            <ul className="grid gap-px overflow-hidden border-y border-line bg-line sm:grid-cols-2 xl:grid-cols-5">
              {checks(data).map(({ label, good, count, icon, href }) => (
                <li key={label} className="flex items-center gap-3 bg-surface px-5 py-3.5 last:odd:sm:col-span-2 last:odd:xl:col-span-1">
                  <span aria-hidden className={cn('flex size-9.5 shrink-0 items-center justify-center rounded-[10px]', count ? 'bg-amber-soft text-amber-ink' : 'bg-mint-soft text-mint')}>
                    {count ? icon : <CircleCheck size={20} />}
                  </span>
                  <span className="min-w-0 text-[13px] leading-snug">
                    {count > 0 && <b className="block text-lg leading-tight font-bold text-ink-950">{number(count)}</b>}
                    {count > 0 && href ? (
                      <a href={href} className="hover:text-brand-700 hover:underline">
                        {label}
                      </a>
                    ) : count > 0 ? (
                      label
                    ) : (
                      <span className="font-medium text-ink-900">{good}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <DataTable
              caption="Products to improve, most sold first"
              rows={showsAll ? data.issues : data.issues.slice(0, FIRST)}
              rowKey={(issue) => issue.product_id}
              columns={COLUMNS}
              empty={<EmptyState compact icon={<CircleCheck />} title="Nothing to improve" text="Every product on sale has what search engines need." />}
            />
          </>
        )}
      </Loaded>
    </ChartCard>
  );
}

const checks = (data: SeoHealth): { label: string; good: string; count: number; icon: ReactNode; href?: string }[] => [
  { label: 'Products without a description', good: 'Every product has a description', count: data.products_missing_description, icon: <FileText size={19} /> },
  { label: 'Products without a picture', good: 'Every product has a picture', count: data.products_missing_image, icon: <ImageIcon size={19} /> },
  { label: 'Printed books without an ISBN', good: 'Every printed book has an ISBN', count: data.products_missing_isbn, icon: <ScanBarcode size={19} />, href: '/admin/isbn?problem=missing' },
  { label: 'Product titles over 70 letters', good: 'No product title is too long', count: data.products_long_title, icon: <Type size={19} />, href: '/admin/seo/meta?type=product' },
  { label: 'Categories without a description', good: 'Every category has a description', count: data.categories_missing_description, icon: <FolderTree size={19} />, href: '/admin/categories' },
];
