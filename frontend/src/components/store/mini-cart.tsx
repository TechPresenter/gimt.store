'use client';

import { ShoppingCart, Truck } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import type { CartItem } from '@/types/api';
import { useCart } from '@/components/providers/cart';
import { useFeature } from '@/components/providers/features';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { Drawer } from '@/components/ui/overlay';
import { QtyStepper } from '@/components/ui/qty-stepper';
import { Skeleton } from '@/components/ui/skeleton';
import { digitalLabel } from '@/lib/digital-label';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { routes } from '@/lib/urls';

/** How far the cart is from free delivery. Also used on the cart page. */
export function FreeDeliveryBar({ subtotal, gap }: { subtotal: number; gap: number }) {
  const t = useT();
  const { isOn, only } = useFeature('free_delivery_bar');
  const reached = gap <= 0;
  if (!isOn) return null;
  return (
    <div className={cn('rounded-xl bg-brand-50 px-3.5 py-3 text-[13px] font-medium text-ink-900', only)}>
      <p className="flex items-center gap-2">
        <Truck size={17} aria-hidden className={reached ? 'text-mint' : 'text-brand-600'} />
        {reached ? t('cart.freeReached') : t('cart.freeGap', { amount: inr(gap) })}
      </p>
      <div aria-hidden className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface">
        <div className={`h-full rounded-full transition-[width] duration-300 ${reached ? 'bg-mint' : 'bg-brand-500'}`} style={{ width: `${reached ? 100 : (subtotal / (subtotal + gap)) * 100}%` }} />
      </div>
    </div>
  );
}

function Line({ item, onNavigate }: { item: CartItem; onNavigate: () => void }) {
  const t = useT();
  const { update, remove } = useCart();
  const { product } = item;
  const href = routes.product(product.slug);
  return (
    <li className="flex gap-3 py-4">
      <Link href={href} onClick={onNavigate} tabIndex={-1} aria-hidden className="shrink-0">
        <MediaImage src={product.image} alt="" width={72} height={72} className="size-[72px] rounded-lg border border-line object-contain p-1" />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <Link href={href} onClick={onNavigate} className="line-clamp-2 text-[13px] leading-5 font-semibold text-ink-900 hover:text-brand-700">
            {product.name}
          </Link>
          <span className="shrink-0 text-sm font-bold text-ink-950">{inr(item.line_total)}</span>
        </div>
        {item.issue && <p className="mt-0.5 text-xs font-semibold text-rose-ink">{item.issue}</p>}
        <div className="mt-2 flex items-center justify-between gap-3">
          {product.type === 'digital' ? (
            <span className="text-xs font-medium text-ink-500">{t(digitalLabel(product))}</span>
          ) : (
            <QtyStepper size="sm" name={product.name} value={item.qty} max={product.max_per_order} onChange={(qty) => update(item, qty)} />
          )}
          <button type="button" onClick={() => remove(item)} aria-label={`${t('cart.remove')}: ${product.name}`} className="min-h-8 rounded px-1.5 text-xs font-semibold text-ink-500 hover:text-rose">
            {t('cart.remove')}
          </button>
        </div>
      </div>
    </li>
  );
}

/**
 * Cart drawer. Mounted once in the store layout; open it with useCart().setDrawerOpen(true).
 * @param hasGst the seller is registered for GST, so prices include it
 */
export function MiniCart({ hasGst }: { hasGst: boolean }) {
  const t = useT();
  const { cart, failed, loading, saving, load, drawerOpen, setDrawerOpen } = useCart();
  const close = () => setDrawerOpen(false);

  useEffect(() => {
    if (drawerOpen) void load();
  }, [drawerOpen, load]);

  const totals = cart?.totals;
  const hasItems = !!cart?.items.length;
  return (
    <Drawer
      open={drawerOpen}
      onClose={close}
      title={totals?.item_count ? `${t('cart.title')} (${totals.item_count})` : t('cart.title')}
      footer={
        hasItems && totals ? (
          <div aria-busy={saving}>
            <div className="flex items-baseline justify-between text-ink-900">
              <span className="font-semibold">{t('cart.subtotal')}</span>
              <span className="text-lg font-bold">{inr(totals.subtotal - totals.coupon_discount)}</span>
            </div>
            {totals.you_save > 0 && <p className="text-right text-[13px] font-semibold text-mint-ink">{t('cart.savings', { amount: inr(totals.you_save) })}</p>}
            <p className="mt-1 text-xs text-ink-500">{t(hasGst ? 'cart.deliveryNoteGst' : 'cart.deliveryNote')}</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Button href={routes.cart} variant="outline" onClick={close}>
                {t('cart.view')}
              </Button>
              <Button href={routes.checkout} onClick={close}>
                {t('cart.checkout')}
              </Button>
            </div>
          </div>
        ) : undefined
      }
    >
      {cart ? (
        hasItems && totals ? (
          <>
            {cart.has_physical && <FreeDeliveryBar subtotal={totals.subtotal - totals.coupon_discount} gap={totals.free_shipping_gap} />}
            <ul className="divide-y divide-line">
              {cart.items.map((item) => (
                <Line key={item.id} item={item} onNavigate={close} />
              ))}
            </ul>
          </>
        ) : (
          <EmptyState
            compact
            icon={<ShoppingCart />}
            title={t('cart.empty')}
            text={t('cart.emptyText')}
            action={
              <Button href={routes.shop} onClick={close}>
                {t('cart.startShopping')}
              </Button>
            }
          />
        )
      ) : failed && !loading ? (
        <Alert
          tone="error"
          title={t('cart.loadFailed')}
          action={
            <Button size="sm" variant="outline" onClick={() => void load()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : (
        <div role="status" aria-label={t('cart.title')} className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="size-[72px]" />
              <div className="flex-1 space-y-2 pt-1">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      )}
    </Drawer>
  );
}
