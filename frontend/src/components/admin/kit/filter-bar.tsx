'use client';

import { ListFilter, Search, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input, Select, type SelectOption } from '@/components/ui/input';
import type { AdminList } from '@/lib/admin/use-admin-list';
import { cn } from '@/lib/cn';
import { number } from '@/lib/format';
import { DateRangePicker } from './date-range-picker';

export interface ListFilterField<F extends string> {
  name: F;
  /** Accessible name; the empty choice reads `all`. */
  label: string;
  /** "All categories" */
  all: string;
  options: readonly SelectOption[];
}

interface FilterBarProps<Row, F extends string, M> {
  list: AdminList<Row, F, M>;
  /** Placeholder of the search box, naming what it searches. Leave out for lists without search. */
  search?: string;
  filters?: ListFilterField<F>[];
  /** Adds a date range; the list needs the filters "from" and "to". */
  dates?: boolean;
  /** Buttons at the end, e.g. <ExportButton />. */
  children?: ReactNode;
}

/** Search, filters and buttons above a DataTable. On phones the filters open below the search box. */
export function FilterBar<Row, F extends string, M>({ list, search, filters = [], dates, children }: FilterBarProps<Row, F, M>) {
  const [open, setOpen] = useState(false);
  const values = list.filters as Record<string, string>;
  const setAny = list.set as (change: Record<string, string>) => void;
  const hasFilters = filters.length > 0 || dates;
  const from = values.from ?? '';
  const to = values.to ?? '';

  return (
    <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-4">
      {search && (
        <Input
          type="search"
          aria-label={search}
          placeholder={search}
          value={list.search}
          onChange={(e) => list.setSearch(e.target.value)}
          leading={<Search size={17} />}
          className="min-w-0 flex-1 basis-40 md:max-w-sm md:basis-60 [&_input]:text-ellipsis"
        />
      )}
      {hasFilters && (
        <Button variant="outline" className="md:hidden" aria-expanded={open} icon={<ListFilter size={16} />} onClick={() => setOpen(!open)}>
          Filters
        </Button>
      )}
      {hasFilters && (
        <div className={cn('flex flex-wrap items-center gap-2.5 max-md:w-full max-md:[&>*]:flex-1 max-md:[&>*]:basis-36 md:contents', !open && 'max-md:hidden')}>
          {filters.map((filter) => (
            <Select key={filter.name} aria-label={filter.label} value={values[filter.name] ?? ''} placeholder={filter.all} options={filter.options} onChange={(e) => setAny({ [filter.name]: e.target.value })} className="md:max-w-52" />
          ))}
          {dates && <DateRangePicker look="compact" anyTime="Any time" value={from && to ? { from, to } : null} onChange={(range) => setAny({ from: range?.from ?? '', to: range?.to ?? '' })} />}
        </div>
      )}
      {list.activeCount > 0 && (
        <Button variant="ghost" size="sm" icon={<X size={15} />} onClick={list.reset}>
          Clear
        </Button>
      )}
      {children && <div className="flex flex-wrap items-center gap-2.5 max-md:w-full max-md:[&>*]:flex-1 md:ml-auto">{children}</div>}
    </div>
  );
}

interface FilterTabsProps<Row, F extends string, M> {
  list: AdminList<Row, F, M>;
  /** The filter these tabs set. */
  name: F;
  label: string;
  /** Use value '' for "All". Counts usually come from list.meta. */
  tabs: { value: string; label: string; count?: number }[];
}

/** One filter as a row of tabs, e.g. the order statuses with their counts. */
export function FilterTabs<Row, F extends string, M>({ list, name, label, tabs }: FilterTabsProps<Row, F, M>) {
  const setAny = list.set as (change: Record<string, string>) => void;
  return (
    <div role="group" aria-label={label} className="scrollbar-none flex gap-1.5 overflow-x-auto border-b border-line px-4 py-3 md:flex-wrap">
      {tabs.map((tab) => {
        const active = list.filters[name] === tab.value;
        return (
          <button key={tab.value} type="button" aria-pressed={active} onClick={() => setAny({ [name]: tab.value })} className={cn('flex min-h-8.5 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold whitespace-nowrap transition-colors', active ? 'border-brand-600 bg-brand-600 text-on-brand' : 'border-line bg-surface text-ink-900 hover:border-brand-300 hover:text-brand-700')}>
            {tab.label}
            {tab.count !== undefined && <span className="text-xs tabular-nums opacity-65">{number(tab.count)}</span>}
          </button>
        );
      })}
    </div>
  );
}
