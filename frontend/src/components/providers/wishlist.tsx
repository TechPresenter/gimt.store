'use client';

import { createContext, use, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { ProductCard } from '@/types/api';
import { api, errorMessage } from '@/lib/api-client';
import { useT } from '@/lib/i18n';
import { createIdStore } from '@/lib/storage';
import { useAuth } from './auth';
import { useToast } from './toast';

interface WishlistContextValue {
  /** Newest first. Guests keep them in this browser, members on the server. */
  ids: readonly number[];
  count: number;
  has: (productId: number) => boolean;
  toggle: (product: Pick<ProductCard, 'id'>) => void;
}

const guest = createIdStore('gimt_wishlist', 100);
const WishlistContext = createContext<WishlistContextValue | null>(null);

export function useWishlist(): WishlistContextValue {
  const context = use(WishlistContext);
  if (!context) throw new Error('useWishlist needs <WishlistProvider>');
  return context;
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const toast = useToast();
  const { state: auth } = useAuth();
  const isMember = !!auth?.user;
  const guestIds = useSyncExternalStore(guest.subscribe, guest.get, guest.getServer);
  const [memberIds, setMemberIds] = useState<readonly number[]>([]);

  // After sign-in the guest list moves to the account.
  useEffect(() => {
    if (!auth?.user) return;
    setMemberIds(auth.wishlist_ids);
    const ids = guest.get();
    if (!ids.length) return;
    api.post<{ ids: number[] }>('/wishlist/merge', { ids }).then(
      (merged) => {
        guest.set([]);
        setMemberIds(merged.ids);
      },
      () => {
        // Kept in the browser and tried again on the next visit.
      },
    );
  }, [auth]);

  const ids = isMember ? memberIds : guestIds;

  const toggle = useCallback(
    ({ id }: Pick<ProductCard, 'id'>) => {
      const saved = ids.includes(id);
      const next = saved ? ids.filter((other) => other !== id) : [id, ...ids];
      toast.info(t(saved ? 'product.removedFromWishlist' : 'product.savedToWishlist'));
      if (!isMember) return guest.set(next);
      setMemberIds(next);
      const request = saved ? api.delete<{ ids: number[] }>(`/wishlist/${id}`) : api.put<{ ids: number[] }>(`/wishlist/${id}`);
      request.then(
        (result) => setMemberIds(result.ids),
        (error: unknown) => {
          setMemberIds(ids);
          toast.error(errorMessage(error));
        },
      );
    },
    [ids, isMember, t, toast],
  );

  const value = useMemo<WishlistContextValue>(() => {
    const lookup = new Set(ids);
    return { ids, count: ids.length, has: (id) => lookup.has(id), toggle };
  }, [ids, toggle]);
  return <WishlistContext value={value}>{children}</WishlistContext>;
}
