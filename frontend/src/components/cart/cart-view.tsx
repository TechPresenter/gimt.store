'use client';

import { ArrowRight, Download, ShoppingCart } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/providers/auth';
import { useCart } from '@/components/providers/cart';
import { Feature } from '@/components/providers/features';
import { FreeDeliveryBar } from '@/components/store/mini-cart';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { SmartLink } from '@/components/ui/smart-link';
import { Skeleton } from '@/components/ui/skeleton';
import { inr, plural } from '@/lib/format';
import { BUY_BAR } from '@/lib/height-var';
import { loginUrl, routes } from '@/lib/urls';
import { CartLine } from './cart-line';
import { CartSuggestions } from './cart-suggestions';
import { CouponBox } from './coupon-box';
import { cartRows, PriceRows } from './price-rows';
import { TrustNotes } from './trust-notes';
import { isHeld, UnpaidNotice } from './unpaid-notice';

function CartSkeleton() {
  return (
    <div role="status" aria-label="Loading your cart" className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <Card className="space-y-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-5">
            <Skeleton className="size-[84px] rounded-xl sm:size-32" />
            <div className="flex-1 space-y-3 pt-1">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-9 w-32" />
            </div>
          </div>
        ))}
      </Card>
      <Skeleton className="h-80 rounded-card" />
    </div>
  );
}

/** @param hasGst the seller is registered for GST, so prices include it */
export function CartView({ hasGst }: { hasGst: boolean }) {
  const router = useRouter();
  const { status } = useAuth();
  const { cart, loading, failed, saving, load, flush } = useCart();
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    void load();
  }, [load]);

  async function checkout() {
    setLeaving(true);
    await flush();
    router.push(routes.checkout);
  }

  if (!cart) {
    return (
      <>
        <h1 className="mb-5 text-2xl sm:text-[28px]">Your cart</h1>
        {failed && !loading ? (
          <Alert
            tone="error"
            title="We could not load your cart"
            action={
              <Button size="sm" variant="outline" onClick={() => void load()}>
                Try again
              </Button>
            }
          >
            Please check your connection and try again.
          </Alert>
        ) : (
          <CartSkeleton />
        )}
      </>
    );
  }

  const { items, totals } = cart;
  if (!items.length) {
    return (
      <>
        <h1 className="sr-only">Your cart</h1>
        <EmptyState
          icon={<ShoppingCart />}
          title="Your cart is empty"
          text="Find books, e-books, stationery and study gear to get started."
          action={
            <>
              <Button href={routes.shop}>Start shopping</Button>
              {status === 'guest' ? (
                <Button href={loginUrl(routes.cart)} variant="outline">
                  Sign in to see saved items
                </Button>
              ) : (
                <Feature name="wishlist">
                  <Button href={routes.wishlist} variant="outline">
                    Open my wishlist
                  </Button>
                </Feature>
              )}
            </>
          }
        />
        <CartSuggestions slug={null} inCart={[]} />
      </>
    );
  }

  const problems = items.filter((i) => i.issue).length;
  const changed = items.filter((i) => i.issue && !isHeld(i)).length;
  const payable = totals.subtotal - totals.coupon_discount;
  const checkoutButton = (size: 'md' | 'lg') => (
    <Button size={size} full loading={leaving} disabled={problems > 0} onClick={() => void checkout()} iconRight={<ArrowRight size={18} aria-hidden />}>
      Checkout
    </Button>
  );

  return (
    <>
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="text-2xl sm:text-[28px]">
          Your cart <span className="text-base font-medium text-ink-500">({plural(totals.item_count, 'item')})</span>
        </h1>
        <SmartLink href={routes.shop} className="text-[13px] font-semibold text-brand-700 hover:underline">
          Continue shopping
        </SmartLink>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-4">
          <UnpaidNotice cart={cart} />
          {changed > 0 && (
            <Alert tone="warning" title={changed === 1 ? 'One item needs your attention' : `${changed} items need your attention`}>
              The stock has changed. Update what is marked below to check out.
            </Alert>
          )}
          {cart.has_physical && <FreeDeliveryBar subtotal={payable} gap={totals.free_shipping_gap} />}
          <Card className="py-0 sm:py-0">
            <ul className="divide-y divide-line">
              {items.map((item) => (
                <CartLine key={item.id} item={item} />
              ))}
            </ul>
          </Card>
          {cart.has_digital && (
            <p className="flex items-start gap-2 text-[13px] text-ink-500">
              <Download size={16} aria-hidden className="mt-0.5 shrink-0 text-brand-600" />
              E-books open in your account right after payment. They need online payment, so cash on delivery is not offered for this cart.
            </p>
          )}
        </div>

        <aside aria-label="Order summary" className="space-y-4 lg:sticky lg:top-32">
          <CouponBox cart={cart} />
          <Card aria-busy={saving} className={saving ? 'transition-opacity [&_dl]:opacity-60' : undefined}>
            <h2 className="mb-4 text-[15px]">Price details</h2>
            <PriceRows
              rows={cartRows({ totals, hasPhysical: cart.has_physical, couponCode: cart.coupon?.code, deliveryLabel: 'Delivery (estimate)' })}
              total={totals.grand_total}
              totalLabel="Total"
              note={hasGst && 'Includes GST'}
            />
            {totals.you_save > 0 && <p className="mt-4 rounded-lg bg-mint-soft px-3 py-2 text-center text-[13px] font-semibold text-mint-ink">You save {inr(totals.you_save)} on this order</p>}
            <div className="mt-4 max-lg:hidden">{checkoutButton('lg')}</div>
          </Card>
          <TrustNotes />
        </aside>
      </div>

      <CartSuggestions slug={items.at(-1)?.product.slug ?? null} inCart={items.map((i) => i.product.id)} />

      <div ref={BUY_BAR} className="above-tabbar sticky z-30 -mx-(--gutter,1rem) mt-8 flex items-center gap-4 border-t border-line bg-surface px-(--gutter,1rem) py-2.5 shadow-[0_-6px_20px_color-mix(in_srgb,var(--color-brand-900)_8%,transparent)] md:-mx-(--gutter,1.5rem) md:px-(--gutter,1.5rem) lg:hidden">
        <p className="shrink-0">
          <span className="block text-xl leading-tight font-bold text-ink-950 tabular-nums">{inr(totals.grand_total)}</span>
          {totals.you_save > 0 && <span className="text-xs font-semibold text-mint-ink">You save {inr(totals.you_save)}</span>}
        </p>
        <div className="flex-1">{checkoutButton('md')}</div>
      </div>
    </>
  );
}
