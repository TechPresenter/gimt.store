'use client';

import { Heart, MessageCircleQuestion } from 'lucide-react';
import Link from 'next/link';
import type { ProductCard as Product } from '@/types/api';
import { useFeature } from '@/components/providers/features';
import { useWishlist } from '@/components/providers/wishlist';
import { Badge } from '@/components/ui/badge';
import { MediaImage } from '@/components/ui/media-image';
import { Price } from '@/components/ui/price';
import { SmartLink } from '@/components/ui/smart-link';
import { Rating } from '@/components/ui/stars';
import { wholeWords } from '@/components/ui/whole-words';
import { cn } from '@/lib/cn';
import { digitalLabel } from '@/lib/digital-label';
import { useT } from '@/lib/i18n';
import { routes } from '@/lib/urls';
import { CartButton, ON_CARD } from './cart-button';
import { useEnquire } from './enquire';

/** Heart button; on cards and product pages. */
export function WishlistButton({ product, className }: { product: Pick<Product, 'id' | 'name'>; className?: string }) {
  const t = useT();
  const { has, toggle } = useWishlist();
  const { isOn } = useFeature('wishlist');
  const saved = has(product.id);
  if (!isOn) return null;
  return (
    <button
      type="button"
      data-card-part="wishlist"
      aria-pressed={saved}
      aria-label={t(saved ? 'product.wishlistRemove' : 'product.wishlistAdd', { name: product.name })}
      onClick={() => toggle(product)}
      className={cn('flex size-10 items-center justify-center rounded-full text-ink-950 transition hover:scale-110 hover:text-rose active:scale-95', saved && 'text-rose', className)}
    >
      <Heart size={18} strokeWidth={2} fill={saved ? 'currentColor' : 'none'} aria-hidden />
    </button>
  );
}

interface ProductCardProps {
  product: Product;
  /** Set on cards above the fold so their picture loads first. */
  priority?: boolean;
  className?: string;
}

/** The whole card opens the product; heart and cart button sit above that link. */
export function ProductCard({ product, priority, className }: ProductCardProps) {
  const t = useT();
  const enquire = useEnquire();

  return (
    <article
      data-card
      className={cn(
        'group relative isolate flex h-full flex-col rounded-product border border-line bg-surface px-2 py-2.5 transition-shadow duration-200 hover:border-brand-200 hover:shadow-lift',
        className,
      )}
    >
      <div className="relative">
        <MediaImage
          src={product.image}
          alt={product.name}
          width={320}
          height={320}
          sizes="(min-width: 1280px) 200px, (min-width: 768px) 25vw, 45vw"
          preload={priority}
          className={cn('mx-auto aspect-[1.45] w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]', !product.in_stock && 'opacity-50')}
        />
        <div className="absolute top-0 left-0 flex flex-col items-start gap-1">
          {product.type === 'digital' && <Badge tone="blue">{t(digitalLabel(product))}</Badge>}
          {product.is_new && <Badge tone="mint">{t('product.new')}</Badge>}
        </div>
        <WishlistButton product={product} className="absolute -top-2 -right-2 z-10" />
      </div>

      <div className="mt-2 flex flex-1 flex-col">
        <h3 className="font-body line-clamp-2 text-[13px] leading-[1.2rem] font-semibold text-ink-950">
          <Link href={routes.product(product.slug)} prefetch={false} title={product.name} className="outline-none after:absolute after:inset-0 after:rounded-product focus-visible:after:outline-2 focus-visible:after:outline-brand-500">
            {wholeWords(product.name)}
          </Link>
        </h3>
        {product.authors.length > 0 && <p data-card-part="author" className="mt-0.5 truncate text-xs text-ink-500">{product.authors.join(', ')}</p>}
        {product.rating_count > 0 && (
          <span data-card-part="rating" className="mt-1 flex">
            <Rating value={product.rating_avg} count={product.rating_count} />
          </span>
        )}
        {!product.in_stock ? (
          <p className="mt-1 text-xs font-semibold text-ink-500">{t('product.outOfStock')}</p>
        ) : (
          product.low_stock_left !== null && <p className="mt-1 text-xs font-semibold text-rose-ink">{t('product.lowStock', { count: product.low_stock_left })}</p>
        )}

        <div data-card-part="buy" className="mt-auto flex items-center justify-between gap-1 pt-1.5">
          <Price price={product.price} mrp={product.mrp} discountPercent={product.discount_percent} />
          {enquire ? (
            <SmartLink href={enquire(product)} data-card-part="add" data-cart-btn="card" aria-label={`${t('product.enquire')}: ${product.name}`} title={t('product.enquire')} className={ON_CARD}>
              <span data-cart-icon className="flex shrink-0">
                <MessageCircleQuestion size={16} aria-hidden />
              </span>
              <span aria-hidden data-card-part="add-label" className="hidden text-[13px] font-semibold">
                {t('product.enquire')}
              </span>
            </SmartLink>
          ) : product.in_stock && (
            <CartButton product={product} place="card" />
          )}
        </div>
      </div>
    </article>
  );
}
