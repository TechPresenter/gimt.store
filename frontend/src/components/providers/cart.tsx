'use client';

import { useRouter } from 'next/navigation';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Cart, CartItem, ProductCard } from '@/types/api';
import { track } from '@/lib/analytics';
import { api, errorMessage, isSignedOut } from '@/lib/api-client';
import { useT } from '@/lib/i18n';
import { routes } from '@/lib/urls';
import { useAuth } from './auth';
import { useFeatureHere } from './features';
import { useToast } from './toast';

/** What add() needs; a ProductCard fits. */
export type CartProduct = Pick<ProductCard, 'id' | 'name' | 'price' | 'mrp'> & Partial<Pick<ProductCard, 'brand' | 'category'>>;

/** What visitors see once a product is in the cart. */
export type AfterAdding = 'message' | 'drawer' | 'nothing';

interface CartContextValue {
  /** null until load() has run; the badge uses `count`, which is always known. */
  cart: Cart | null;
  count: number;
  loading: boolean;
  /** load() failed; offer a retry. */
  failed: boolean;
  /** A change is on its way to the server. */
  saving: boolean;
  /** Fetches the cart. The cart page and the drawer call it when they open. */
  load: () => Promise<void>;
  /** Resolves to false when the item could not be added (the reason is shown as a toast). */
  add: (product: CartProduct, qty?: number, after?: AfterAdding) => Promise<boolean>;
  addMany: (items: { product: CartProduct; qty: number }[], after?: AfterAdding) => Promise<boolean>;
  /** Shows the new quantity at once; quick clicks are sent as one request. */
  update: (item: CartItem, qty: number) => void;
  remove: (item: CartItem) => void;
  /** Rejects with ApiError when the code is refused. */
  applyCoupon: (code: string) => Promise<Cart>;
  removeCoupon: () => Promise<void>;
  /** Use a cart returned by another endpoint, e.g. reorder. */
  replace: (cart: Cart) => void;
  /** Sends waiting quantity changes and resolves when the server has them all. Await it before checkout. */
  flush: () => Promise<void>;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
}

const CartContext = createContext<CartContextValue | null>(null);
const DEBOUNCE_MS = 300;

/** When the session turns out to be over, the visitor goes on as a guest: the same request then concerns the guest cart. */
const orAsGuest = <T,>(request: () => Promise<T>) =>
  request().catch((error: unknown) => {
    if (isSignedOut(error)) return request();
    throw error;
  });

export function useCart(): CartContextValue {
  const context = use(CartContext);
  if (!context) throw new Error('useCart needs <CartProvider>');
  return context;
}

/** Local estimate shown until the server answers. */
function withQty(cart: Cart, itemId: number, qty: number): Cart {
  const items = cart.items.flatMap((i) =>
    i.id !== itemId ? [i] : qty > 0 ? [{ ...i, qty, line_total: i.product.price * qty, line_mrp: i.product.mrp * qty }] : [],
  );
  const sum = (pick: (i: CartItem) => number) => items.reduce((total, i) => total + pick(i), 0);
  const subtotal = sum((i) => i.line_total);
  const mrpTotal = sum((i) => i.line_mrp);
  const { coupon_discount, shipping_total, free_shipping_gap: gap } = cart.totals;
  return {
    ...cart,
    items,
    totals: {
      ...cart.totals,
      item_count: sum((i) => i.qty),
      subtotal,
      mrp_total: mrpTotal,
      product_discount: mrpTotal - subtotal,
      you_save: mrpTotal - subtotal + coupon_discount,
      grand_total: Math.max(0, subtotal - coupon_discount) + shipping_total,
      free_shipping_gap: gap > 0 ? Math.max(0, gap - (subtotal - cart.totals.subtotal)) : 0,
    },
  };
}

export function CartProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const slidesIn = useFeatureHere('mini_cart');
  const { state: auth } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const running = useRef(0);
  /** Changes that were not sent yet; `from` is the quantity before the first click of the series. */
  const waiting = useRef(new Map<number, { timer: ReturnType<typeof setTimeout>; send: () => void; from: number }>());
  const loaded = useRef(false);

  const replace = useCallback((next: Cart) => {
    loaded.current = true;
    setCart(next);
    setCount(next.totals.item_count);
    setFailed(false);
  }, []);

  const flush = useCallback(async () => {
    for (const { timer, send } of [...waiting.current.values()]) {
      clearTimeout(timer);
      send();
    }
    await queue.current;
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      await flush();
      replace(await orAsGuest(() => api.get<Cart>('/cart')));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [flush, replace]);

  /** One request at a time, in order. Only the last answer is shown, so older ones never undo newer clicks. */
  const enqueue = useCallback(
    (request: () => Promise<Cart>): Promise<Cart> => {
      running.current++;
      setSaving(true);
      const result = queue.current.then(request);
      queue.current = result.then(
        (next) => {
          running.current--;
          if (running.current || waiting.current.size) return;
          replace(next);
          setSaving(false);
        },
        () => {
          running.current--;
          if (running.current || waiting.current.size) return;
          setSaving(false);
          // The local estimate was wrong: fetch the truth.
          void api.get<Cart>('/cart').then(replace, () => setFailed(true));
        },
      );
      return result;
    },
    [replace],
  );

  // Signing in merges the guest cart on the server.
  useEffect(() => {
    if (!auth) return;
    setCount(auth.cart_count);
    if (loaded.current) void load();
  }, [auth, load]);

  const addMany = useCallback(
    async (items: { product: CartProduct; qty: number }[], after: AfterAdding = 'message') => {
      const first = items[0];
      if (!first) return false;
      setCount((c) => c + items.reduce((n, i) => n + i.qty, 0));
      try {
        await enqueue(() =>
          orAsGuest(() =>
            items.length === 1
              ? api.post<Cart>('/cart/items', { product_id: first.product.id, qty: first.qty })
              : api.post<Cart>('/cart/items/bulk', { items: items.map((i) => ({ product_id: i.product.id, qty: i.qty })) }),
          ),
        );
        items.forEach((i) => track('add_to_cart', i));
        // On the cart page itself the panel would only show the same again.
        if (after === 'drawer' && slidesIn && location.pathname !== routes.cart) setDrawerOpen(true);
        else if (after !== 'nothing') toast.success(t('product.added'), { label: t('cart.view'), onClick: () => (slidesIn ? setDrawerOpen(true) : router.push(routes.cart)) });
        return true;
      } catch (error) {
        toast.error(errorMessage(error));
        return false;
      }
    },
    [enqueue, router, slidesIn, t, toast],
  );
  const add = useCallback((product: CartProduct, qty = 1, after?: AfterAdding) => addMany([{ product, qty }], after), [addMany]);

  const update = useCallback(
    (item: CartItem, qty: number) => {
      const before = waiting.current.get(item.id);
      const from = before?.from ?? item.qty;
      clearTimeout(before?.timer);
      setCart((c) => c && withQty(c, item.id, qty));
      setCount((c) => Math.max(0, c + qty - item.qty));
      setSaving(true);

      const send = () => {
        waiting.current.delete(item.id);
        enqueue(() => (qty > 0 ? api.patch<Cart>(`/cart/items/${item.id}`, { qty }) : api.delete<Cart>(`/cart/items/${item.id}`))).catch((error: unknown) => {
          if (!isSignedOut(error)) toast.error(errorMessage(error));
        });
        const change = qty - from;
        if (change < 0) track('remove_from_cart', { product: item.product, qty: -change });
        else if (change > 0) track('add_to_cart', { product: item.product, qty: change });
      };
      waiting.current.set(item.id, { timer: setTimeout(send, qty > 0 ? DEBOUNCE_MS : 0), send, from });
    },
    [enqueue, toast],
  );
  const remove = useCallback((item: CartItem) => update(item, 0), [update]);

  const applyCoupon = useCallback((code: string) => enqueue(() => api.post<Cart>('/cart/coupon', { code })), [enqueue]);
  const removeCoupon = useCallback(async () => {
    try {
      await enqueue(() => api.delete<Cart>('/cart/coupon'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }, [enqueue, toast]);

  const value = useMemo<CartContextValue>(
    () => ({ cart, count, loading, failed, saving, load, add, addMany, update, remove, applyCoupon, removeCoupon, replace, flush, drawerOpen, setDrawerOpen }),
    [cart, count, loading, failed, saving, load, add, addMany, update, remove, applyCoupon, removeCoupon, replace, flush, drawerOpen],
  );
  return <CartContext value={value}>{children}</CartContext>;
}
