'use client';

import type { ReactNode } from 'react';
import type { ProductCard } from '@/types/api';
import { useFeature } from '@/components/providers/features';
import { cn } from '@/lib/cn';
import { T } from '@/lib/i18n';
import { useRecentlyViewed } from '@/lib/recently-viewed';
import { useApi } from '@/lib/use-api';
import { ProductRail, ProductSlider } from './product-rail';

/** Products opened in this browser; renders nothing until there are some. `exclude` leaves out the product on screen, `heading` replaces the title. */
export function RecentlyViewedRail({ exclude, heading, className }: { exclude?: number; heading?: ReactNode; className?: string }) {
  const { isOn, only } = useFeature('recently_viewed');
  const ids = useRecentlyViewed(exclude);
  const { data } = useApi<ProductCard[]>(isOn && ids.length ? '/products/by-ids' : null, { ids: ids.join(',') });
  const products = ids.length ? (data ?? []) : [];
  const label = 'Recently viewed products';
  if (!products.length) return null;
  if (!heading) return <ProductRail label={label} title={<T k="product.recentlyViewed" />} products={products} className={cn(className, only)} />;
  return (
    <>
      {heading}
      <ProductSlider label={label} products={products} />
    </>
  );
}
