'use client';

import { useRouter } from 'next/navigation';
import { createContext, use, useCallback, useEffect, useOptimistic, useRef, useSyncExternalStore, useTransition, type ReactNode } from 'react';
import type { Facets, ProductQuery } from '@/types/api';
import { useFeatureHere } from '@/components/providers/features';
import { readStored, writeStored } from '@/lib/storage';
import { listingUrl } from '@/lib/urls';
import { splitSlugs, type MainCategory, type MultiKey } from './listing-query';

export interface ListingState {
  /** Path of the page without filters. */
  base: string;
  query: ProductQuery;
  total: number;
  facets: Facets;
  /** Filters the page has already decided, e.g. the exam on an exam page. */
  hidden: string[];
  mains: MainCategory[];
}

type View = 'grid' | 'list';
interface ListingContextValue extends ListingState {
  /** How products are shown until the visitor chooses. */
  look: View;
  /** The next products are on their way. */
  pending: boolean;
  /** Shows `query` at once, then loads its products. `toResults` moves the page to the first product. */
  go: (query: ProductQuery, toResults?: boolean) => void;
  /** Changes some filters and returns to page 1. */
  patch: (changes: ProductQuery, toResults?: boolean) => void;
  toggle: (key: MultiKey, slug: string, toResults?: boolean) => void;
}

export const RESULTS_ID = 'products';
const ListingContext = createContext<ListingContextValue | null>(null);

export function useListing(): ListingContextValue {
  const context = use(ListingContext);
  if (!context) throw new Error('useListing needs <ListingProvider>');
  return context;
}

/** The URL is the state: every change is a navigation, so Back, reload and shared links all work. */
export function ListingProvider({ children, ...state }: ListingState & { look: View; children: ReactNode }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useOptimistic(state.query);
  const scrollWhenReady = useRef(false);
  const { base, mains } = state;

  const go = useCallback(
    (next: ProductQuery, toResults = false) => {
      if (toResults) scrollToResults();
      scrollWhenReady.current = toResults;
      startTransition(() => {
        setQuery(next);
        router.push(listingUrl(base, next), { scroll: false });
      });
    },
    [base, router, setQuery],
  );

  // Page 2 has no banners above the products, so the position is only final once it is on screen.
  useEffect(() => {
    if (!scrollWhenReady.current) return;
    scrollWhenReady.current = false;
    scrollToResults();
  }, [state.query]);

  const patch = (changes: ProductQuery, toResults?: boolean) => go({ ...query, ...changes, page: undefined }, toResults);
  const toggle = (key: MultiKey, slug: string, toResults?: boolean) => {
    const chosen = splitSlugs(query[key]);
    // A subcategory narrows its main category down, so it takes that one's place.
    const narrowed = key === 'category' ? mains.filter((m) => m.children?.includes(slug) ?? true).map((m) => m.slug) : [];
    const next = chosen.includes(slug) ? chosen.filter((s) => s !== slug) : [...chosen.filter((s) => !narrowed.includes(s)), slug];
    patch({ [key]: next.join(',') || undefined }, toResults);
  };

  return <ListingContext value={{ ...state, query, pending, go, patch, toggle }}>{children}</ListingContext>;
}

const scrollToResults = () => document.getElementById(RESULTS_ID)?.scrollIntoView();

const VIEW_KEY = 'gimt_view';
const viewListeners = new Set<() => void>();

/** Grid or list, remembered in this browser while visitors may choose. */
export function useView(): [View, (view: View) => void] {
  const { look } = useListing();
  const canChoose = useFeatureHere('list_view');
  const view = useSyncExternalStore(
    (fn) => {
      viewListeners.add(fn);
      return () => viewListeners.delete(fn);
    },
    () => {
      const chosen = canChoose && readStored<string | null>(VIEW_KEY, null);
      return chosen === 'list' || chosen === 'grid' ? chosen : look;
    },
    () => look,
  );
  return [
    view,
    (next) => {
      writeStored(VIEW_KEY, next);
      viewListeners.forEach((fn) => fn());
    },
  ];
}
