'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import type { ProductCard } from '@/types/api';
import { useConsent } from '@/components/providers/consent';
import { ProductGrid, ProductGridSkeleton } from '@/components/store/product-grid';
import { Pagination } from '@/components/ui/pagination';
import { track } from '@/lib/analytics';
import { cn } from '@/lib/cn';
import { listingUrl } from '@/lib/urls';
import { useListing, useView } from './listing-context';
import { ProductRow } from './product-row';

/** Quick answers only dim the old products; the skeleton is for slow ones. */
const SKELETON_AFTER = 300;

export function ListingResults({ products, list, totalPages }: { products: ProductCard[]; list: string; totalPages: number }) {
  const { base, query, pending, go } = useListing();
  const [view] = useView();
  const { isCounting } = useConsent();
  const [slow, setSlow] = useState(false);
  if (!pending && slow) setSlow(false);

  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setSlow(true), SKELETON_AFTER);
    return () => clearTimeout(timer);
  }, [pending]);
  // Waits for consent: track() drops everything that comes before it.
  useEffect(() => {
    if (isCounting) track('view_item_list', { list, items: products });
  }, [list, products, isCounting]);

  const page = Number(query.page ?? 1);
  // Real links for crawlers and new tabs; a plain click stays in place and moves to the first product.
  function onPageClick(e: MouseEvent) {
    const link = (e.target as Element).closest('a');
    if (!link || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const target = new URL(link.href).searchParams.get('page') ?? undefined;
    if (target !== query.page) go({ ...query, page: target }, true);
  }

  if (slow) return <ProductGridSkeleton columns="beside" count={Math.max(8, products.length)} />;
  return (
    <div aria-busy={pending} className={cn('transition-opacity duration-200', pending && 'opacity-50')}>
      {view === 'list' ? (
        <ul className="space-y-3">
          {products.map((product, i) => (
            <li key={product.id}>
              <ProductRow product={product} priority={i < 2} />
            </li>
          ))}
        </ul>
      ) : (
        <ProductGrid products={products} columns="beside" />
      )}
      <div onClickCapture={onPageClick}>
        <Pagination page={page} totalPages={totalPages} href={(p) => listingUrl(base, { ...query, page: String(p) })} className="mt-8" />
      </div>
    </div>
  );
}
