'use client';

import { useEffect } from 'react';
import type { ProductCard } from '@/types/api';
import { useConsent } from '@/components/providers/consent';
import { track } from '@/lib/analytics';
import { api } from '@/lib/api-client';
import { recordView } from '@/lib/recently-viewed';

type Viewed = Pick<ProductCard, 'id' | 'name' | 'slug' | 'price' | 'mrp' | 'brand' | 'category'>;

/** Counts the visit, adds the product to "Recently viewed" and reports it to analytics. */
export function ViewTracker({ product }: { product: Viewed }) {
  const { isCounting } = useConsent();
  useEffect(() => {
    recordView(product.id);
    // The counter is a nicety: a failure must not disturb the visitor.
    api.post(`/products/${product.slug}/view`).catch(() => undefined);
    // Once per product, not for every new object with the same product.
  }, [product.id]);
  // Once more when the tags start after consent; the shop's own counter knows it by then.
  useEffect(() => track('view_item', { product }), [product.id, isCounting]);
  return null;
}
