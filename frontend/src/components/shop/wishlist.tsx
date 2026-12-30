'use client';

import { Heart, ShoppingCart, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ProductCard } from '@/types/api';
import { useAuth } from '@/components/providers/auth';
import { useCart } from '@/components/providers/cart';
import { Feature } from '@/components/providers/features';
import { useWishlist } from '@/components/providers/wishlist';
import { EnquireButton, useEnquire } from '@/components/store/enquire';
import { ProductCard as Card } from '@/components/store/product-card';
import { ProductGridSkeleton } from '@/components/store/product-grid';
import { RecentlyViewedRail } from '@/components/store/recently-viewed-rail';
import { Alert } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { api, errorMessage, isAbort } from '@/lib/api-client';
import { plural } from '@/lib/format';
import { loginUrl, routes } from '@/lib/urls';

/** /products/by-ids answers at most this many. */
const BATCH = 24;

async function fetchProducts(ids: readonly number[], isMember: boolean, signal: AbortSignal): Promise<ProductCard[]> {
  if (isMember) return api.get<ProductCard[]>('/wishlist', { signal });
  const batches = Array.from({ length: Math.ceil(ids.length / BATCH) }, (_, i) => ids.slice(i * BATCH, (i + 1) * BATCH));
  const results = await Promise.all(batches.map((batch) => api.get<ProductCard[]>('/products/by-ids', { query: { ids: batch.join(',') }, signal })));
  return results.flat();
}

export function Wishlist() {
  const { status } = useAuth();
  const { ids, toggle } = useWishlist();
  const { add, addMany } = useCart();
  const enquire = useEnquire();
  const [products, setProducts] = useState<ProductCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [purging, setPurging] = useState(false);
  const [busy, setBusy] = useState<number | 'all' | null>(null);

  // Removing a product only hides it; the list is fetched again when something unknown is added.
  const known = !!products && ids.every((id) => products.some((p) => p.id === id));
  useEffect(() => {
    if (status === 'loading' || known) return;
    const controller = new AbortController();
    fetchProducts(ids, status === 'member', controller.signal).then(
      (list) => {
        setProducts(list);
        setError(null);
      },
      (cause: unknown) => !isAbort(cause) && setError(errorMessage(cause)),
    );
    return () => controller.abort();
    // `known` changes with the answer and must not start a second request for products that are gone.
  }, [status, ids, attempt]);

  const shown = products?.filter((p) => ids.includes(p.id)) ?? [];
  const buyable = shown.filter((p) => p.in_stock);
  const gone = products && !known ? ids.filter((id) => !products.some((p) => p.id === id)) : [];

  // One per render: every toggle starts from the list as it is now.
  const nextGone = gone[0];
  useEffect(() => {
    if (!purging) return;
    if (nextGone === undefined) setPurging(false);
    else toggle({ id: nextGone });
  }, [purging, nextGone]);

  async function moveToCart(product: ProductCard) {
    setBusy(product.id);
    if (await add(product)) toggle(product);
    setBusy(null);
  }
  async function addAll() {
    setBusy('all');
    await addMany(buyable.map((product) => ({ product, qty: 1 })));
    setBusy(null);
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-[22px] leading-tight font-extrabold text-ink-950 sm:text-[28px]">Your wishlist</h1>
          {shown.length > 0 && <p className="mt-1 text-[13px] text-ink-500">{plural(shown.length, 'saved product')}</p>}
        </div>
        {!enquire && buyable.length > 1 && (
          <Button variant="outline" icon={<ShoppingCart size={16} />} loading={busy === 'all'} onClick={addAll}>
            Add all to cart
          </Button>
        )}
      </div>

      {status === 'guest' && shown.length > 0 && (
        <Alert tone="info" action={<Button size="sm" variant="outline" href={loginUrl(routes.wishlist)}>Sign in</Button>} className="mb-5">
          This list is saved in this browser only. Sign in to keep it on all your devices.
        </Alert>
      )}
      {gone.length > 0 && (
        <Alert tone="warning" action={<Button size="sm" variant="outline" loading={purging} onClick={() => setPurging(true)}>Remove</Button>} className="mb-5">
          {plural(gone.length, 'saved product is', 'saved products are')} no longer sold.
        </Alert>
      )}

      {error ? (
        <Alert tone="error" title="We could not load your wishlist" action={<Button size="sm" onClick={() => setAttempt(attempt + 1)}>Try again</Button>}>
          {error}
        </Alert>
      ) : products === null ? (
        <ProductGridSkeleton count={6} />
      ) : shown.length ? (
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {shown.map((product) => (
            <li key={product.id} className="flex min-w-0 flex-col gap-2">
              <Card product={product} className="flex-1" />
              <div className="flex gap-2">
                {enquire ? (
                  <EnquireButton product={product} className="min-h-10 min-w-0 flex-1 shrink" />
                ) : (
                  <Button size="sm" variant="outline" loading={busy === product.id} disabled={!product.in_stock} onClick={() => moveToCart(product)} className="min-h-10 min-w-0 flex-1 shrink">
                    {product.in_stock ? 'Move to cart' : 'Out of stock'}
                  </Button>
                )}
                <IconButton label={`Remove ${product.name}`} variant="outline" icon={<Trash2 size={16} />} onClick={() => toggle(product)} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={<Heart />}
          title="Nothing saved yet"
          text="Tap the heart on any product to keep it here for later."
          action={
            <>
              <Button href={routes.shop}>Browse products</Button>
              <Feature name="collections">
                <Button href={routes.collection('best-sellers')} variant="outline">
                  See best sellers
                </Button>
              </Feature>
            </>
          }
        />
      )}
      <RecentlyViewedRail className="mt-12" />
    </>
  );
}
