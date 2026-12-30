'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { createIdStore } from './storage';

const store = createIdStore('gimt_recent', 16);

/** Call from the product page. Newest first. */
export const recordView = (productId: number) => store.set([productId, ...store.get().filter((id) => id !== productId)]);
export const clearRecentlyViewed = () => store.set([]);

/** Product ids, newest first; empty while rendering on the server. */
export function useRecentlyViewed(exclude?: number): number[] {
  const ids = useSyncExternalStore(store.subscribe, store.get, store.getServer);
  return useMemo(() => ids.filter((id) => id !== exclude), [ids, exclude]);
}
