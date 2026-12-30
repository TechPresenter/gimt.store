'use client';

import type { ReactNode } from 'react';
import type { ProductQuery } from '@/types/api';
import { useFeature } from '@/components/providers/features';
import { cn } from '@/lib/cn';
import { useListing } from './listing-context';
import { splitSlugs, type MultiKey } from './listing-query';

export interface QuickFilter {
  key: keyof ProductQuery;
  value: string;
  label: string;
}

/** Chips that switch one filter of the listing below and take the visitor to the results. */
export function QuickFilters({ title, options, dark, className }: { title: ReactNode; options: QuickFilter[]; dark?: boolean; className?: string }) {
  const { query, hidden, patch, toggle } = useListing();
  const { isOn, only } = useFeature('quick_filters');
  const shown = options.filter((o) => !hidden.includes(o.key));
  if (!isOn || !shown.length) return null;
  return (
    <div className={cn('flex min-w-0 items-start gap-3', only, className)}>
      <span className={cn('shrink-0 text-[13px] leading-9 font-semibold', dark ? 'text-white/85' : 'text-ink-900')}>{title}</span>
      <ul className="scrollbar-none -my-1 flex min-w-0 gap-2 overflow-x-auto py-1 lg:flex-wrap">
        {shown.map((o) => {
          const chosen = splitSlugs(query[o.key]);
          const active = chosen.includes(o.value);
          const multi = !['type', 'is_combo', 'max_price', 'min_discount'].includes(o.key);
          return (
            <li key={`${o.key}-${o.value}`} className="shrink-0">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => (multi ? toggle(o.key as MultiKey, o.value, true) : patch({ [o.key]: active ? undefined : o.value }, true))}
                className={cn(
                  'min-h-9 rounded-full border px-4 text-[13px] font-medium whitespace-nowrap transition-colors',
                  active
                    ? 'border-sun-400 bg-sun-400 font-semibold text-ink-950'
                    : dark
                      ? 'border-white/35 bg-white/12 text-white hover:bg-white/25'
                      : 'border-line bg-surface text-ink-900 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700',
                )}
              >
                {o.label}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
