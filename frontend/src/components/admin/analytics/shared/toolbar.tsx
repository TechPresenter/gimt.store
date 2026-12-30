'use client';

import { ListFilter, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DateRangePicker } from '@/components/admin/kit/date-range-picker';
import { Input } from '@/components/ui/input';
import { Popover } from '@/components/ui/popover';
import { Spinner } from '@/components/ui/spinner';
import { rangeText } from '@/lib/admin/dates';
import { cn } from '@/lib/cn';
import { number } from '@/lib/format';
import type { TrafficFilter, TrafficRow } from '@/types/analytics';
import { FILTER_NAMES, filterText, RowIcon, UNKNOWN } from './names';
import { MAX_DAYS, useReport, type Traffic } from './use-traffic';

const NAMES = Object.keys(FILTER_NAMES) as TrafficFilter[];

/** Period and filters above every report. What is chosen here applies to all pages of the statistics. */
export function Toolbar({ traffic, hide = [] }: { traffic: Traffic; /** Filters that make no sense on this page. */ hide?: TrafficFilter[] }) {
  const { range, preset, previous, filters, setRange, setFilter, clearFilters } = traffic;
  const active = NAMES.filter((name) => filters[name] && !hide.includes(name));
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <DateRangePicker look="compact" longest={MAX_DAYS} value={range} preset={preset} onChange={(next, key) => next && setRange(next, key)} className="h-10!" placement="bottom-start" />
      <Popover
        label="Add a filter"
        triggerClass="flex h-10 items-center gap-2 rounded-[10px] border border-dashed border-edge bg-surface px-3.5 text-sm font-medium text-ink-900 transition-colors hover:border-brand-300 hover:text-brand-700"
        trigger={
          <>
            <ListFilter size={16} aria-hidden /> Filter
          </>
        }
        panelClass="w-[19rem]"
      >
        {(close) => (
          <FilterPanel
            traffic={traffic}
            names={NAMES.filter((name) => !hide.includes(name))}
            onPick={(name, value) => {
              setFilter(name, value);
              close();
            }}
          />
        )}
      </Popover>
      {active.map((name) => (
        <span key={name} className="flex h-10 max-w-full items-center rounded-[10px] bg-brand-50 pl-3.5 text-sm text-brand-800 ring-1 ring-brand-200 ring-inset">
          <span className="truncate">
            {FILTER_NAMES[name].label}: <b className="font-semibold">{labelOf(name, filters[name]!)}</b>
          </span>
          <button type="button" aria-label={`Remove the filter ${FILTER_NAMES[name].label}`} onClick={() => setFilter(name, '')} className="flex size-10 shrink-0 items-center justify-center rounded-[10px] hover:text-rose">
            <X size={15} aria-hidden />
          </button>
        </span>
      ))}
      {active.length > 1 && (
        <button type="button" onClick={clearFilters} className="h-10 rounded-[10px] px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50">
          Clear all
        </button>
      )}
      <p className="text-[13px] text-ink-500 sm:ml-auto">Compared with {rangeText(previous)}</p>
    </div>
  );
}

/** Names that were seen in a list, so that a chip says "India" and not "IN". */
const seen = new Map<string, string>();
const labelOf = (name: TrafficFilter, value: string) => seen.get(`${name}:${value}`) ?? filterText(name, value);
export const remember = (name: TrafficFilter, row: TrafficRow) => void seen.set(`${name}:${row.key || UNKNOWN}`, row.label);

function FilterPanel({ traffic, names, onPick }: { traffic: Traffic; names: TrafficFilter[]; onPick: (name: TrafficFilter, value: string) => void }) {
  const [name, setName] = useState<TrafficFilter | null>(null);
  const [query, setQuery] = useState('');
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const { data, error, loading } = useReport<TrafficRow[]>(name && 'table', { ...traffic.query, [name ?? '']: undefined, by: name && FILTER_NAMES[name].by, q: settled, per_page: 30, sort: 'sessions' });
  const row = 'flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[13.5px] text-ink-900 hover:bg-brand-50 hover:text-brand-700';

  if (!name) {
    return (
      <ul className="p-2">
        {names.map((one) => (
          <li key={one}>
            <button type="button" onClick={() => setName(one)} className={row}>
              <span className="flex-1">{FILTER_NAMES[one].label}</span>
              {traffic.filters[one] && <span className="max-w-32 truncate text-xs text-ink-500">{labelOf(one, traffic.filters[one])}</span>}
            </button>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="p-2">
      <button type="button" onClick={() => setName(null)} className="mb-2 px-1 text-[13px] font-semibold text-brand-700 hover:underline">
        All filters
      </button>
      <Input autoFocus type="search" aria-label={`Search: ${FILTER_NAMES[name].label}`} placeholder={FILTER_NAMES[name].label} value={query} onChange={(e) => setQuery(e.target.value)} leading={<Search size={16} />} />
      <ul aria-busy={loading} className={cn('mt-2 max-h-72 overflow-y-auto overscroll-contain transition-opacity', loading && data && 'opacity-60')}>
        {data?.map((one) => (
          <li key={one.key}>
            <button
              type="button"
              onClick={() => {
                remember(name, one);
                onPick(name, one.key || UNKNOWN);
              }}
              className={row}
            >
              <span className="flex w-5 shrink-0 justify-center text-ink-500 empty:hidden [&_svg]:size-4">
                <RowIcon by={FILTER_NAMES[name].by} value={one.key} />
              </span>
              <span className="min-w-0 flex-1 truncate">{one.label}</span>
              <span className="text-xs text-ink-500 tabular-nums">{number(one.sessions)}</span>
            </button>
          </li>
        ))}
        {!data && !error && (
          <li className="flex justify-center py-6">
            <Spinner />
          </li>
        )}
        {(error || (data && !data.length)) && <li className="px-2.5 py-4 text-[13px] text-ink-500">{error ? error.message : 'Nothing in this period.'}</li>}
      </ul>
    </div>
  );
}
