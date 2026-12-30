'use client';

import { LayoutGrid, List, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import type { ProductSort } from '@/types/api';
import { Feature, useFeature } from '@/components/providers/features';
import { Button } from '@/components/ui/button';
import { CountBadge } from '@/components/ui/badge';
import { Select } from '@/components/ui/input';
import { Drawer } from '@/components/ui/overlay';
import { cn } from '@/lib/cn';
import { number, plural } from '@/lib/format';
import { FilterPanel } from './filter-panel';
import { useListing, useView } from './listing-context';
import { filterChips, SORTS, withoutFilters } from './listing-query';

interface ToolbarProps {
  /** First and last product on this page. */
  from: number;
  to: number;
  sort: ProductSort;
}

export function ListingToolbar({ from, to, sort }: ToolbarProps) {
  const { query, total, facets, mains, pending, go, patch } = useListing();
  const filters = useFeature('filters');
  const hasReviews = useFeature('reviews').isOn && facets.has_ratings;
  const [open, setOpen] = useState(false);
  const [view, setView] = useView();
  const chips = filterChips(query, facets, mains);
  const clear = () => go(withoutFilters(query));
  const sorts = SORTS.filter(({ value }) => (value === 'relevance' ? query.q || sort === value : value !== 'rating' || hasReviews || sort === value));

  return (
    <div className="mb-3 space-y-3">
      <div className="flex items-center gap-2 rounded-card border border-line bg-surface p-2 shadow-card sm:gap-3 sm:pl-4">
        {filters.isOn && (
          <Button data-filters-button variant="outline" size="sm" icon={<SlidersHorizontal size={16} />} onClick={() => setOpen(true)} className={cn('min-h-10 lg:hidden', filters.only)}>
            Filters
            <CountBadge count={chips.length} className="bg-brand-600" />
          </Button>
        )}
        <p role="status" className={cn('min-w-0 flex-1 text-[13px] text-ink-600 transition-opacity', filters.isOn ? 'max-sm:text-right' : 'max-sm:pl-2', pending && 'opacity-50')}>
          {total > 0 && (
            <span className="max-sm:hidden">
              {number(from)}–{number(to)} of{' '}
            </span>
          )}
          <span className="font-semibold text-ink-900">{plural(total, 'product')}</span>
        </p>
        <Feature name="sorting">
          <label className="flex items-center gap-2 text-[13px] text-ink-500">
            <span className="max-md:sr-only">Sort by</span>
            <Select
              value={query.sort ?? sort}
              onChange={(e) => patch({ sort: e.target.value as ProductSort })}
              options={sorts}
              className="w-36 sm:w-44 [&_select]:h-10 [&_select]:pr-8 [&_select]:text-[13px]! [&_select]:font-semibold"
            />
          </label>
        </Feature>
        <Feature name="list_view">
          <div role="group" aria-label="View" className="flex rounded-[10px] border border-line p-0.5 max-sm:hidden">
            {(
              [
                ['grid', 'Grid view', LayoutGrid],
                ['list', 'List view', List],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                aria-label={label}
                title={label}
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className={cn('flex size-9 items-center justify-center rounded-lg transition-colors', view === value ? 'bg-brand-600 text-on-brand' : 'text-ink-500 hover:text-brand-700')}
              >
                <Icon size={17} />
              </button>
            ))}
          </div>
        </Feature>
      </div>

      {chips.length > 0 && (
        <ul aria-label="Active filters" className="flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <li key={chip.key}>
              <button
                type="button"
                aria-label={`Remove filter ${chip.label}`}
                onClick={() => go(chip.without)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 py-1 pr-2.5 pl-3.5 text-[13px] font-medium text-brand-800 transition-colors hover:border-brand-400"
              >
                {chip.label}
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={clear} className="min-h-8 px-2 text-[13px] font-semibold text-brand-700 hover:underline">
              Clear all
            </button>
          </li>
        </ul>
      )}

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Filters"
        side="left"
        footer={
          <div className="flex gap-3">
            <Button variant="outline" onClick={clear} disabled={!chips.length} className="flex-1">
              Clear all
            </Button>
            <Button onClick={() => setOpen(false)} loading={pending} className="flex-[1.4]">
              Show {plural(total, 'product')}
            </Button>
          </div>
        }
      >
        <FilterPanel />
      </Drawer>
    </div>
  );
}
