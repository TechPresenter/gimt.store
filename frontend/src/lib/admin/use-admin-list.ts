'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ApiError } from '@/lib/api-client';
import { toQuery, type Query } from '@/lib/query';
import type { PageMeta } from '@/types/api';
import { useAdminData } from './use-admin-data';

const SEARCH_DELAY = 300;

interface ListOptions<F extends string> {
  /** Query names this list understands besides q, sort and page. */
  filters?: readonly F[];
  /** Values that apply until someone picks another, e.g. { status: 'pending' }. Pick "" to clear them. */
  defaults?: Partial<Record<F | 'sort', string>>;
  /** Always sent, never shown in the URL. */
  fixed?: Query;
  perPage?: number;
  /** Keeps the state in memory instead of the URL: for lists in dialogs or a second list on a page. */
  local?: boolean;
}

type Change<F extends string> = Partial<Record<F | 'q' | 'sort' | 'page', string | null>>;

export interface AdminList<Row, F extends string = string, M = unknown> {
  /** null until the first answer. */
  rows: Row[] | null;
  meta: (PageMeta & M) | null;
  loading: boolean;
  error: ApiError | null;
  page: number;
  sort: string;
  /** Current value of a filter; '' when not set. */
  filters: Record<F, string>;
  /** How many filters differ from the start, search included. */
  activeCount: number;
  /** Text of the search box; the list follows after a short pause. */
  search: string;
  setSearch: (text: string) => void;
  /** Changes filters or sorting and goes back to page 1. */
  set: (change: Change<F>) => void;
  setPage: (page: number) => void;
  reset: () => void;
  reload: () => void;
  /** Replaces the rows on screen, e.g. after a PATCH: setRows((rows) => rows.map(…)). */
  setRows: (update: (rows: Row[]) => Row[]) => void;
  /** Filters without the page, for CSV downloads. */
  query: Query;
  path: string;
}

/**
 * A paged admin list whose search, filters, sorting and page live in the URL, so a reload,
 * the back button and a copied link all show the same rows.
 */
export function useAdminList<Row, M = unknown, F extends string = string>(path: string, options: ListOptions<F> = {}): AdminList<Row, F, M> {
  const { filters: names = [] as readonly F[], defaults = {} as Partial<Record<F | 'sort', string>>, fixed, perPage = 20, local = false } = options;
  const urlParams = useSearchParams();
  const [ownParams, setOwnParams] = useState(() => new URLSearchParams());
  const params = local ? ownParams : urlParams;

  const read = (name: F | 'sort') => params.get(name) ?? defaults[name] ?? '';
  const q = params.get('q') ?? '';
  const sort = read('sort');
  const page = Math.max(1, Number(params.get('page')) || 1);
  const filters = Object.fromEntries(names.map((name) => [name, read(name)])) as Record<F, string>;
  const activeCount = names.filter((name) => filters[name] !== (defaults[name] ?? '')).length + (q ? 1 : 0);

  const latest = useRef({ defaults, names });
  useEffect(() => {
    latest.current = { defaults, names };
  });

  const change = useCallback(
    (next: Change<F>) => {
      const apply = (current: URLSearchParams) => {
        const result = new URLSearchParams(current);
        if (!('page' in next)) result.delete('page');
        for (const [name, value] of Object.entries(next) as [F | 'q' | 'sort' | 'page', string | null | undefined][]) {
          const start = name === 'q' || name === 'page' ? '' : (latest.current.defaults[name] ?? '');
          if ((value ?? '') === start || (name === 'page' && value === '1')) result.delete(name);
          else result.set(name, value ?? '');
        }
        return result;
      };
      if (local) return setOwnParams(apply);
      const text = apply(new URLSearchParams(location.search)).toString();
      history[next.page ? 'pushState' : 'replaceState'](null, '', location.pathname + (text && `?${text}`));
    },
    [local],
  );

  const [search, setSearch] = useState(q);
  const sent = useRef(q);
  useEffect(() => {
    if (q === sent.current) return;
    sent.current = q;
    setSearch(q);
  }, [q]);
  useEffect(() => {
    const text = search.trim();
    if (text === sent.current) return;
    const timer = setTimeout(() => {
      sent.current = text;
      change({ q: text } as Change<F>);
    }, SEARCH_DELAY);
    return () => clearTimeout(timer);
  }, [search, change]);

  const queryText = toQuery({ ...fixed, ...filters, q, sort });
  const query = useMemo(() => Object.fromEntries(new URLSearchParams(queryText)), [queryText]);
  const { data, meta, loading, error, reload, setData } = useAdminData<Row[], PageMeta & M>(path, { ...query, page: page > 1 ? page : undefined, per_page: perPage });

  // The last row of the last page was deleted, or an old link points past the end.
  const lastPage = meta?.total_pages ?? 1;
  const beyond = !loading && !!data && !data.length && page > 1;
  useEffect(() => {
    if (beyond) change({ page: String(Math.max(1, lastPage)) } as Change<F>);
  }, [beyond, lastPage, change]);

  const reset = useCallback(() => {
    sent.current = '';
    setSearch('');
    change({ ...Object.fromEntries(latest.current.names.map((name) => [name, latest.current.defaults[name] ?? ''])), q: '' } as Change<F>);
  }, [change]);

  return {
    rows: data,
    meta,
    loading,
    error,
    page,
    sort,
    filters,
    activeCount,
    search,
    setSearch,
    set: change,
    setPage: (next) => change({ page: String(next) } as Change<F>),
    reset,
    reload,
    setRows: (update) => data && setData(update(data)),
    query,
    path,
  };
}
