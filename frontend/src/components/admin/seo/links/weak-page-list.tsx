'use client';

import { CircleCheck, Lightbulb, Radar } from 'lucide-react';
import Link from 'next/link';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { timeAgo } from '@/lib/admin/dates';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { number } from '@/lib/format';
import type { SeoWeakPage } from '@/types/seo';
import { ShopLink } from '../shared';

const COLUMNS: AdminColumn<SeoWeakPage>[] = [
  {
    key: 'page',
    header: 'Page',
    sort: 'path',
    phone: 'title',
    className: 'max-w-sm',
    cell: ({ name, path }) => (
      <>
        <span className="block font-semibold text-ink-900">{name}</span>
        <ShopLink path={path} className="mt-0.5 text-xs" />
      </>
    ),
  },
  { key: 'links', header: 'Links to it', align: 'right', sort: { asc: 'fewest', desc: 'most' }, cell: ({ links }) => <span className="font-semibold text-ink-900">{number(links)}</span> },
  { key: 'depth', header: 'Clicks from home', align: 'right', from: 'xl', sort: 'depth', cell: ({ depth }) => depth ?? 'not reachable' },
  {
    key: 'suggestions',
    header: 'Good places for a link',
    className: 'max-w-xl',
    cell: ({ path, suggestions }) =>
      suggestions.length ? (
        <ul className="grid gap-1.5 text-left">
          {suggestions.map(({ path: from, name, edit_url, reason }) => (
            <li key={from} className="flex gap-2">
              <Lightbulb size={15} aria-hidden className="mt-0.5 shrink-0 text-star" />
              <span className="min-w-0">
                <Link href={edit_url} className="font-semibold text-brand-700 hover:underline">
                  {name}
                </Link>{' '}
                <span className="text-[13px] text-ink-500">{reason}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-ink-500">No text mentions it yet. {path.startsWith('/product/') ? 'Add it to a collection.' : 'Link to it from an article or the homepage.'}</span>
      ),
  },
];

export function WeakPageList() {
  const list = useAdminList<SeoWeakPage, { checked_at: string | null; is_partial: boolean }>('/seo/links', { defaults: { sort: 'fewest' } });
  const { meta } = list;
  if (meta && !meta.checked_at) {
    return (
      <Card>
        <EmptyState
          compact
          icon={<Radar />}
          title="Check the shop first"
          text="The site audit counts the links between the pages. After it you see here which pages are hard to find, and where a link would fit."
          action={<Button href="/admin/seo/audit">Go to the site audit</Button>}
        />
      </Card>
    );
  }
  return (
    <>
      <Card flush>
        <FilterBar list={list} search="Search by address or title">
          {meta?.checked_at && (
            <p className="text-[13px] text-ink-500">
              Counted {timeAgo(meta.checked_at)}
              {meta.is_partial && ', not every page was read'}
            </p>
          )}
        </FilterBar>
        <DataTable caption="Pages with few links" list={list} columns={COLUMNS} rowKey={(row) => row.path} empty={<EmptyState compact icon={<CircleCheck />} title="Every page is well linked" text="No page has fewer links than it should." />} />
      </Card>
    </>
  );
}
