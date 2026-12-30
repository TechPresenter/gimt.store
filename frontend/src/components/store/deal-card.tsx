'use client';

import Link from 'next/link';
import type { Deal } from '@/types/api';
import { DealTimer } from '@/components/product/deal-timer';
import { Feature } from '@/components/providers/features';
import { Button } from '@/components/ui/button';
import { MediaImage } from '@/components/ui/media-image';
import { Price } from '@/components/ui/price';
import { Rating } from '@/components/ui/stars';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { routes } from '@/lib/urls';
import { CartButton } from './cart-button';
import { EnquireButton, useEnquire } from './enquire';

/** Narrow beside the bestsellers on wide screens; `wide` keeps the roomy layout there. */
export function DealCard({ deal, wide }: { deal: Deal; wide?: boolean }) {
  const { product } = deal;
  const t = useT();
  const enquire = useEnquire();

  return (
    <article className="flex flex-col rounded-2xl border border-line bg-surface p-2.5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex h-9 items-center gap-2 rounded-full bg-linear-to-r from-sale-from to-sale-to pr-3.5 pl-2.5 text-base font-bold whitespace-nowrap text-white">
          <MediaImage src="/images/icons/bolt.webp" alt="" width={16} height={20} className="h-5 w-auto" />
          {t.text(deal.title ?? 'Deal of the Day')}
        </h2>
        <Feature name="deal_timer">
          <p className="flex items-center gap-1 text-[13px] font-medium text-ink-900">
            {t('deal.endsIn')} <DealTimer to={deal.ends_at} />
          </p>
        </Feature>
      </div>
      <div className={cn('relative mt-3 flex flex-1 items-center gap-4', !wide && 'xl:mt-1 xl:gap-3 2xl:items-start')}>
        <MediaImage src={product.image} alt={product.name} width={320} height={320} sizes="(min-width: 640px) 230px, 40vw" className={cn('aspect-square w-[42%] shrink-0 object-contain', wide ? 'max-w-[230px]' : 'max-w-[180px] xl:mt-2 xl:w-[142px]')} />
        <div className={cn('min-w-0 flex-1', !wide && 'xl:pt-2')}>
          <h3 className="text-[15px] leading-tight font-semibold text-ink-950">
            <Link href={routes.product(product.slug)} className="hover:text-brand-700">
              {product.name}
            </Link>
          </h3>
          {product.subtitle && <p className="mt-0.5 text-[12.5px] leading-snug font-medium text-ink-900">{product.subtitle}</p>}
          {product.rating_count > 0 && (
            <p className="mt-2.5">
              <Rating value={product.rating_avg} count={product.rating_count} />
            </p>
          )}
          <p className="mt-2.5">
            <Price price={product.price} mrp={product.mrp} discountPercent={product.discount_percent} pill="off" />
          </p>
          {enquire ? (
            <EnquireButton product={product} full size="md" className={cn('mt-4 sm:max-w-64', !wide && 'xl:max-w-none')} />
          ) : product.in_stock ? (
            <CartButton product={product} place="main" full className={cn('mt-4 sm:max-w-64', !wide && 'xl:max-w-none')} />
          ) : (
            <Button full size="md" disabled className={cn('mt-4 sm:max-w-64', !wide && 'xl:max-w-none')}>
              {t('product.outOfStock')}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
