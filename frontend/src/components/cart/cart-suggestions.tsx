'use client';

import type { ProductCard } from '@/types/api';
import { useFeature } from '@/components/providers/features';
import { ProductRail } from '@/components/store/product-rail';
import { RecentlyViewedRail } from '@/components/store/recently-viewed-rail';
import { useApi } from '@/lib/use-api';
import { routes } from '@/lib/urls';

/** Products that go with the latest cart item, or bestsellers for an empty cart. */
export function CartSuggestions({ slug, inCart }: { slug: string | null; inCart: number[] }) {
  const { isOn, only } = useFeature('cart_suggestions');
  const { data } = useApi<ProductCard[]>(!isOn ? null : slug ? `/products/${slug}/related` : '/products', slug ? undefined : { collection: 'best-sellers', in_stock: '1', per_page: 12 });
  const products = (data ?? []).filter((p) => p.in_stock && !inCart.includes(p.id));
  return (
    <div className="mt-12 space-y-10">
      <ProductRail
        label="Suggested products"
        title={slug ? 'You may also need' : 'Popular right now'}
        icon="/images/icons/fire.webp"
        products={products}
        className={only ?? undefined}
        viewAll={slug ? undefined : routes.collection('best-sellers')}
      />
      <RecentlyViewedRail />
    </div>
  );
}
