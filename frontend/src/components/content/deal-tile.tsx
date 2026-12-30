'use client';

import { Clock } from 'lucide-react';
import type { Deal } from '@/types/api';
import { DealTimer } from '@/components/product/deal-timer';
import { ProductCard } from '@/components/store/product-card';

/** A product card with the time left on its deal. */
export function DealTile({ deal }: { deal: Deal }) {
  return (
    <div className="flex h-full flex-col gap-1.5 rounded-[14px] bg-rose-soft p-1.5">
      <p className="flex min-h-7 flex-wrap items-center justify-center gap-x-1.5 text-xs font-semibold text-rose-ink">
        <Clock size={14} aria-hidden /> Ends in
        <DealTimer to={deal.ends_at} />
      </p>
      <ProductCard product={deal.product} className="flex-1" />
    </div>
  );
}
