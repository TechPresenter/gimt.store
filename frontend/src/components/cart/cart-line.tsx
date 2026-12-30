'use client';

import { CircleAlert, Download, Heart, Trash2 } from 'lucide-react';
import Link from 'next/link';
import type { CartItem } from '@/types/api';
import { useCart } from '@/components/providers/cart';
import { Feature } from '@/components/providers/features';
import { useToast } from '@/components/providers/toast';
import { useWishlist } from '@/components/providers/wishlist';
import { Badge } from '@/components/ui/badge';
import { MediaImage } from '@/components/ui/media-image';
import { QtyStepper } from '@/components/ui/qty-stepper';
import { digitalLabel } from '@/lib/digital-label';
import { inr } from '@/lib/format';
import { T } from '@/lib/i18n';
import { routes } from '@/lib/urls';
import { isHeld } from './unpaid-notice';

const ACTION = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1.5 text-[13px] font-semibold text-ink-600 hover:text-brand-700';

export function CartLine({ item }: { item: CartItem }) {
  const { update, remove, add } = useCart();
  const wishlist = useWishlist();
  const toast = useToast();
  const { product, qty, issue, unpaid_order, in_library } = item;
  const href = routes.product(product.slug);
  const isDigital = product.type === 'digital';
  // The number in "Only 2 left" or "You can buy up to 5" is the quantity that works.
  const possible = Number(/\d+/.exec(issue ?? '')?.[0] ?? 0);

  function onRemove() {
    remove(item);
    toast.info(`Removed ${product.name}`, { label: 'Undo', onClick: () => void add(product, qty) });
  }
  function onMove() {
    if (wishlist.has(product.id)) toast.info('Moved to your wishlist');
    else wishlist.toggle(product);
    remove(item);
  }

  return (
    <li className="flex gap-3.5 py-5 sm:gap-5">
      <Link href={href} tabIndex={-1} aria-hidden className="shrink-0">
        <MediaImage src={product.image} alt="" width={128} height={128} className="size-[84px] rounded-xl border border-line object-contain p-1.5 sm:size-32 sm:p-2" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-col gap-x-6 gap-y-1.5 sm:flex-row sm:justify-between">
          <div className="min-w-0">
            <Link href={href} className="line-clamp-2 text-[15px] leading-snug font-semibold text-ink-900 hover:text-brand-700">
              {product.name}
            </Link>
            <p className="mt-1 truncate text-[13px] text-ink-500">{product.authors.join(', ') || product.brand?.name || product.category.name}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-baseline gap-x-2 sm:flex-col sm:items-end">
            <span className="text-lg font-bold text-ink-950 tabular-nums">{inr(item.line_total)}</span>
            {item.line_mrp > item.line_total && (
              <span className="text-[13px] text-ink-500">
                <s>
                  <span className="sr-only">MRP </span>
                  {inr(item.line_mrp)}
                </s>
                {product.discount_percent > 0 && <span className="ml-1.5 font-semibold text-mint-ink">{product.discount_percent}% off</span>}
              </span>
            )}
            {qty > 1 && <span className="text-xs text-ink-500">{inr(product.price)} each</span>}
          </div>
        </div>

        {issue ? (
          <div role="status" className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-rose-soft px-3 py-1.5 text-[13px] font-semibold text-rose-ink">
            <span className="flex items-center gap-1.5">
              <CircleAlert size={15} aria-hidden />
              {issue}
            </span>
            {isHeld(item) && unpaid_order ? (
              <Link href={routes.order(unpaid_order)} className="min-h-8 content-center underline underline-offset-2">
                Pay or cancel it
              </Link>
            ) : possible > 0 ? (
              <button type="button" onClick={() => update(item, possible)} className="min-h-8 underline underline-offset-2">
                Change to {possible}
              </button>
            ) : (
              <span className="font-medium">Remove it to continue, or save it for later.</span>
            )}
          </div>
        ) : (
          product.low_stock_left !== null && !isDigital && <p className="mt-1.5 text-[13px] font-semibold text-amber-ink">Only {product.low_stock_left} left</p>
        )}

        {in_library && (
          <p className="mt-1.5 text-[13px] font-semibold text-amber-ink">
            You already have this e-book in{' '}
            <Link href={routes.library} className="underline underline-offset-2">
              My e-books
            </Link>
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-3">
          {isDigital ? (
            <Badge tone="brand" icon={<Download size={13} aria-hidden />}>
              <T k={digitalLabel(product)} /> · 1 copy
            </Badge>
          ) : (
            <QtyStepper name={product.name} value={qty} max={product.max_per_order} onChange={(next) => update(item, next)} onRemove={onRemove} />
          )}
          <Feature name="wishlist">
            <button type="button" onClick={onMove} className={ACTION}>
              <Heart size={16} aria-hidden />
              <span className="max-sm:hidden">Move to wishlist</span>
              <span className="sm:hidden">Save for later</span>
            </button>
          </Feature>
          <button type="button" onClick={onRemove} aria-label={`Remove ${product.name}`} className={ACTION}>
            <Trash2 size={16} aria-hidden />
            <span className="max-sm:hidden">Remove</span>
          </button>
        </div>
      </div>
    </li>
  );
}
