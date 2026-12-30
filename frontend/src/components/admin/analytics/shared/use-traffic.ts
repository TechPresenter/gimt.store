'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDays, presetOf, presetRange, rangeText, type DateRange, type PresetKey } from '@/lib/admin/dates';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { Query } from '@/lib/query';
import type { AnalyticsState, TrafficFilter } from '@/types/analytics';

const FILTERS: readonly TrafficFilter[] = ['channel', 'source', 'campaign', 'device', 'browser', 'os', 'country', 'region', 'city', 'landing', 'path', 'visitor'];
const KEPT = 'admin:analytics';
/** The server counts no more days at once. */
export const MAX_DAYS = 400;
const isDay = (value: string | null): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Of a longer period the server counts the last days. */
export function countedOf({ from, to }: DateRange): DateRange {
  const first = addDays(to, 1 - MAX_DAYS);
  return { from: from < first ? first : from, to };
}

/** The period of the same length just before. */
export function previousOf({ from, to }: DateRange): DateRange {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  return { from: addDays(from, -days), to: addDays(from, -1) };
}

/** The part of the address that all pages of the statistics share. */
function sharedPart(params: URLSearchParams): URLSearchParams {
  const part = new URLSearchParams();
  for (const name of ['from', 'to', ...FILTERS]) if (params.get(name)) part.set(name, params.get(name)!);
  return part;
}

/** Writes that part into the address and leaves the rest of it. */
function putShared(shared: URLSearchParams, toFirstPage = false) {
  const all = new URLSearchParams(location.search);
  for (const name of ['from', 'to', ...FILTERS]) all.delete(name);
  if (toFirstPage) all.delete('page');
  shared.forEach((value, name) => all.set(name, value));
  history.replaceState(null, '', location.pathname + (all.size ? `?${all}` : ''));
}

export interface Traffic {
  range: DateRange;
  /** Set where a period moves along with the calendar: custom reports. */
  preset?: PresetKey;
  /** The period of the same length just before. */
  previous: DateRange;
  /** "last 30 days before" for the tooltip and the dashed line of charts. */
  compareLabel: string;
  filters: Partial<Record<TrafficFilter, string>>;
  /** For useAdminData and useAdminList({ fixed }): days and filters. */
  query: Query;
  setRange: (range: DateRange, preset?: PresetKey) => void;
  /** '' removes the filter. */
  setFilter: (name: TrafficFilter, value: string) => void;
  clearFilters: () => void;
}

/**
 * Period and filters of the statistics. They live in the address, so that a reload and a shared link show the same numbers,
 * and are kept in this tab when somebody goes to the next page of the statistics.
 */
export function useTraffic(): Traffic {
  const url = useSearchParams();
  const [kept, setKept] = useState(() => sessionStorage.getItem(KEPT) ?? '');
  const text = useMemo(() => {
    const own = sharedPart(new URLSearchParams(url));
    return (own.size ? own : new URLSearchParams(kept)).toString();
  }, [url, kept]);
  useEffect(() => {
    // Also what came with a link, such as the period of the dashboard, goes along to the next page.
    sessionStorage.setItem(KEPT, text);
    if (text && !sharedPart(new URLSearchParams(url)).size) putShared(new URLSearchParams(text));
  }, [text, url]);

  const change = useCallback(
    (update: (params: URLSearchParams) => void) => {
      const shared = new URLSearchParams(text);
      update(shared);
      sessionStorage.setItem(KEPT, shared.toString());
      setKept(shared.toString());
      putShared(shared, true);
    },
    [text],
  );

  return useMemo(() => {
    const params = new URLSearchParams(text);
    const [from, to] = [params.get('from'), params.get('to')];
    const range = isDay(from) && isDay(to) && from <= to ? countedOf({ from, to }) : presetRange('30d');
    const previous = previousOf(range);
    const filters: Traffic['filters'] = Object.fromEntries(FILTERS.flatMap((name) => (params.get(name) ? [[name, params.get(name)!]] : [])));
    return {
      range,
      previous,
      compareLabel: rangeText(previous),
      filters,
      query: { ...range, ...filters },
      setRange: (next) =>
        change((shared) => {
          const isUsual = presetOf(next)?.key === '30d';
          for (const name of ['from', 'to'] as const) isUsual ? shared.delete(name) : shared.set(name, next[name]);
        }),
      setFilter: (name, value) => change((shared) => (value ? shared.set(name, value) : shared.delete(name))),
      clearFilters: () => change((shared) => FILTERS.forEach((name) => shared.delete(name))),
    };
  }, [text, change]);
}

/** One report of /admin/analytics with the state of the counting beside it. */
export const useReport = <T>(path: string | null, query: Query) => useAdminData<T, { state: AnalyticsState }>(path && `/analytics/${path}`, query);

/** Percent against the period before; null when there is nothing to compare with. */
export const changeOf = (now: number | null, before: number | null) => (now === null || !before ? null : ((now - before) / before) * 100);
