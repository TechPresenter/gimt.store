'use client';

import Link from 'next/link';
import type { ProductCard } from '@/types/api';
import { CartButton } from '@/components/store/cart-button';
import { EnquireButton, useEnquire } from '@/components/store/enquire';
import { WishlistButton } from '@/components/store/product-card';
import { Badge } from '@/components/ui/badge';
import { MediaImage } from '@/components/ui/media-image';
import { Price } from '@/components/ui/price';
import { Rating } from '@/components/ui/stars';
import { cn } from '@/lib/cn';
import { digitalLabel } from '@/lib/digital-label';
import { inr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { routes } from '@/lib/urls';

/** A product as a wide row: the list view, and the exact match of an ISBN search. */
export function ProductRow({ product, priority }: { product: ProductCard; priority?: boolean }) {
  const t = useT();
  const enquire = useEnquire();

  return (
    <article className="group relative isolate flex gap-3 rounded-xl border border-line bg-surface p-3 transition-shadow duration-200 hover:border-brand-200 hover:shadow-lift sm:gap-5 sm:p-4">
      <MediaImage
        src={product.image}
        alt={product.name}
        width={320}
        height={320}
        sizes="(min-width: 640px) 160px, 112px"
        preload={priority}
        className={cn('size-28 shrink-0 object-contain sm:size-36', !product.in_stock && 'opacity-50')}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:gap-6">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap gap-1.5 empty:hidden">
            {product.type === 'digital' && <Badge tone="blue">{t(digitalLabel(product))}</Badge>}
            {product.is_combo && <Badge>Combo pack</Badge>}
            {product.is_bestseller && <Badge tone="amber">Bestseller</Badge>}
            {product.is_new && <Badge tone="mint">{t('product.new')}</Badge>}
          </div>
          <h3 className="text-[15px] leading-snug font-semibold text-ink-950">
            <Link href={routes.product(product.slug)} prefetch={false} className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-brand-500">
              {product.name}
            </Link>
          </h3>
          {product.subtitle && <p className="mt-0.5 line-clamp-2 text-[13px] text-ink-600">{product.subtitle}</p>}
          <p className="mt-1 text-[13px] text-ink-500">{[product.authors.join(', '), product.brand?.name].filter(Boolean).join(' · ')}</p>
          {product.rating_count > 0 && <Rating value={product.rating_avg} count={product.rating_count} className="mt-1.5" />}
        </div>
        <div className="flex shrink-0 flex-col items-start gap-2 sm:w-44 lg:w-52">
          <Price price={product.price} mrp={product.mrp} discountPercent={product.discount_percent} size="md" pill="off" />
          {product.mrp > product.price && <p className="text-xs font-semibold text-mint-ink">You save {inr(product.mrp - product.price)}</p>}
          {product.in_stock && product.low_stock_left !== null && <p className="text-xs font-semibold text-rose-ink">{t('product.lowStock', { count: product.low_stock_left })}</p>}
          <div className="relative z-10 mt-auto flex w-full items-center gap-1.5">
            {enquire ? (
              <EnquireButton product={product} className="min-h-10 flex-1 max-sm:max-w-40" />
            ) : product.in_stock ? (
              <CartButton product={product} place="main" size="sm" className="min-h-10 flex-1 max-sm:max-w-40" />
            ) : (
              <p className="flex-1 text-[13px] font-semibold text-ink-500">{t('product.outOfStock')}</p>
            )}
            <WishlistButton product={product} />
          </div>
        </div>
      </div>
    </article>
  );
}
