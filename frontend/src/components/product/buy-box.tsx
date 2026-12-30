'use client';

import { BookOpenText, CircleCheck, CircleX, Download, Zap } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Cart, ProductDetail } from '@/types/api';
import type { DeviceSet } from '@/types/design';
import { useCart } from '@/components/providers/cart';
import { useFeature } from '@/components/providers/features';
import { CartButton, useCountedLine } from '@/components/store/cart-button';
import { EnquireButton, useEnquire } from '@/components/store/enquire';
import { WishlistButton } from '@/components/store/product-card';
import { Button, buttonClass } from '@/components/ui/button';
import { Price } from '@/components/ui/price';
import { QtyStepper } from '@/components/ui/qty-stepper';
import { api } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { DEVICE_CLASS } from '@/lib/design/devices';
import { inr } from '@/lib/format';
import { BUY_BAR } from '@/lib/height-var';
import { useT } from '@/lib/i18n';
import { routes } from '@/lib/urls';
import { ShareButton } from './share-button';

type BuyProduct = Pick<ProductDetail, 'id' | 'name' | 'slug' | 'price' | 'mrp' | 'discount_percent' | 'in_stock' | 'low_stock_left' | 'max_per_order' | 'type' | 'brand' | 'category'>;

interface BuyBoxProps {
  product: BuyProduct;
  hasSample: boolean;
  /** Where the buttons also stay in a bar at the bottom once the real ones are out of sight. */
  bar: DeviceSet | 'none';
  children?: ReactNode;
}

/** Stock, quantity and the buttons that sell. */
export function BuyBox({ product, hasSample, bar, children }: BuyBoxProps) {
  const t = useT();
  const router = useRouter();
  const { add, flush } = useCart();
  const enquire = useEnquire();
  const fast = useFeature('buy_now');
  const canSave = useFeature('wishlist').isOn;
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState<'add' | 'buy' | null>(null);
  const [barShown, setBarShown] = useState(false);
  const isCounted = !!useCountedLine(product.id);
  const buttons = useRef<HTMLDivElement>(null);
  const digital = product.type === 'digital';
  const max = Math.min(product.max_per_order, product.low_stock_left ?? product.max_per_order);

  useEffect(() => {
    if (!buttons.current || bar === 'none') return;
    const observer = new IntersectionObserver(([entry]) => setBarShown(!entry?.isIntersecting));
    observer.observe(buttons.current);
    return () => observer.disconnect();
  }, [bar]);

  /** To checkout with at least the chosen quantity: pieces that are in the cart already count, so nothing is doubled. */
  async function buyNow() {
    setBusy('buy');
    await flush();
    const cart = await api.get<Cart>('/cart').catch(() => null);
    const missing = qty - (cart?.items.find((item) => item.product.id === product.id)?.qty ?? 0);
    if (missing <= 0 || (await add(product, missing))) router.push(routes.checkout);
    setBusy(null);
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
      <div className="flex items-center justify-between gap-3">
        {product.in_stock ? (
          <p className="flex items-center gap-2 font-semibold text-mint">
            <CircleCheck size={18} aria-hidden />
            {digital ? 'Ready to download' : 'In stock'}
          </p>
        ) : (
          <p className="flex items-center gap-2 font-semibold text-rose-ink">
            <CircleX size={18} aria-hidden />
            {t('product.outOfStock')}
          </p>
        )}
        <div className="flex">
          <WishlistButton product={product} />
          <ShareButton name={product.name} />
        </div>
      </div>
      {product.low_stock_left !== null && product.in_stock && <p className="mt-1 text-[13px] font-semibold text-rose-ink">{t('product.lowStock', { count: product.low_stock_left })}. Order soon.</p>}
      {digital && !enquire && (
        <p className="mt-2 flex gap-2.5 rounded-xl bg-brand-50 p-3 text-[13px] leading-5 text-ink-900">
          <Download size={17} aria-hidden className="mt-0.5 shrink-0 text-brand-600" />
          Instant download: the files are in your library as soon as you pay. Nothing is shipped.
        </p>
      )}

      {product.in_stock && !digital && !enquire && !isCounted && (
        <div className="mt-4 flex items-center gap-3">
          <span className="text-[13px] font-semibold text-ink-900">Quantity</span>
          <QtyStepper name={product.name} value={qty} max={max} onChange={setQty} />
          {qty > 1 && <span className="text-[13px] text-ink-500">Total {inr(product.price * qty)}</span>}
        </div>
      )}
      <div ref={buttons} className="mt-4 grid gap-2.5">
        {enquire ? (
          <EnquireButton product={product} size="lg" full />
        ) : product.in_stock ? (
          <>
            <CartButton product={product} qty={qty} place="main" size="lg" full disabled={busy !== null} onBusy={(isBusy) => setBusy(isBusy ? 'add' : null)} />
            {fast.isOn && (
              <Button size="lg" full variant="yellow" loading={busy === 'buy'} disabled={busy !== null} icon={<Zap size={19} />} onClick={buyNow} className={fast.only ?? undefined}>
                Buy now
              </Button>
            )}
          </>
        ) : (
          <p className="rounded-xl bg-soft p-3 text-[13px] leading-5">{canSave ? 'Save it to your wishlist and check back soon' : 'Please check back soon'}, or look at the similar products below.</p>
        )}
        {hasSample && (
          <a href={`/api/v1/products/${product.slug}/sample`} target="_blank" rel="noopener" className={buttonClass({ variant: 'outline', size: 'lg', full: true })}>
            <BookOpenText size={19} aria-hidden /> Read free sample
          </a>
        )}
      </div>
      {children}

      {bar !== 'none' && (
        <div
          ref={barShown ? BUY_BAR : undefined}
          aria-hidden={!barShown}
          inert={!barShown}
          className={cn(
            'above-tabbar fixed inset-x-0 z-30 border-t border-line bg-surface shadow-[0_-6px_20px_color-mix(in_srgb,var(--color-brand-900)_10%,transparent)] transition-transform duration-200',
            DEVICE_CLASS[bar],
            !barShown && 'translate-y-[200%]',
          )}
        >
          <div className="container-page flex items-center gap-2.5 py-2.5">
            <p className="min-w-0 flex-1 truncate font-semibold text-ink-950 max-lg:hidden">{product.name}</p>
            <Price price={product.price} mrp={product.mrp} discountPercent={product.discount_percent} pill="none" className="min-w-0 flex-col items-start! max-lg:flex-1 lg:mr-4" />
            {enquire ? (
              <EnquireButton product={product} size="md" className="min-h-11 px-4" />
            ) : product.in_stock ? (
              <>
                <CartButton product={product} qty={qty} place="main" isSecond={fast.isOn} disabled={busy !== null} onBusy={(isBusy) => setBusy(isBusy ? 'add' : null)} className="min-h-11 px-4" />
                {fast.isOn && (
                  <Button variant="yellow" loading={busy === 'buy'} disabled={busy !== null} onClick={buyNow} className={cn('min-h-11 px-4', fast.only)}>
                    Buy now
                  </Button>
                )}
              </>
            ) : (
              <span className="text-sm font-semibold text-ink-500">{t('product.outOfStock')}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
