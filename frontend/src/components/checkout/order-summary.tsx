'use client';

import type { Cart } from '@/types/api';
import { CouponBox } from '@/components/cart/coupon-box';
import { cartRows, PriceRows } from '@/components/cart/price-rows';
import { Card, CardHeader } from '@/components/ui/card';
import { MediaImage } from '@/components/ui/media-image';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';
import { digitalLabel } from '@/lib/digital-label';
import { inr, plural } from '@/lib/format';
import { T } from '@/lib/i18n';
import { routes } from '@/lib/urls';

interface OrderSummaryProps {
  cart: Cart;
  /** The delivery charge is only an estimate until an address is known. */
  estimated: boolean;
  stale: boolean;
  /** The seller is registered for GST. */
  hasGst: boolean;
  onCouponChange: () => void;
  children: React.ReactNode;
}

export function OrderSummary({ cart, estimated, stale, hasGst, onCouponChange, children }: OrderSummaryProps) {
  const { totals } = cart;
  return (
    <>
      <Card>
        <CardHeader
          title={`Your order (${plural(totals.item_count, 'item')})`}
          action={
            <SmartLink href={routes.cart} className="text-[13px] font-semibold text-brand-700 hover:underline">
              Edit cart
            </SmartLink>
          }
          className="mb-1"
        />
        <ul className="max-h-72 divide-y divide-line overflow-y-auto">
          {cart.items.map(({ id, product, qty, line_total, issue, in_library }) => (
            <li key={id} className="flex items-center gap-3 py-3">
              <MediaImage src={product.image} alt="" width={52} height={52} className="size-13 shrink-0 rounded-lg border border-line object-contain p-1" />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[13px] leading-5 font-semibold text-ink-900">{product.name}</p>
                <p className={cn('text-xs', issue ? 'font-semibold text-rose-ink' : 'text-ink-500')}>{issue ?? (product.type === 'digital' ? (
                    <>
                      <T k={digitalLabel(product)} />
                      {in_library && ' · already in My e-books'}
                    </>
                  ) : `Quantity ${qty}`)}</p>
              </div>
              <span className="shrink-0 text-sm font-semibold text-ink-900 tabular-nums">{inr(line_total)}</span>
            </li>
          ))}
        </ul>
      </Card>
      <CouponBox cart={cart} onChange={onCouponChange} />
      <Card aria-busy={stale}>
        <h2 className="mb-4 text-[15px]">Price details</h2>
        <PriceRows
          className={cn('transition-opacity', stale && 'opacity-60')}
          rows={cartRows({ totals, hasPhysical: cart.has_physical, couponCode: cart.coupon?.code, deliveryLabel: estimated ? 'Delivery (estimate)' : 'Delivery' })}
          total={totals.grand_total}
          totalLabel="To pay"
          note={hasGst && totals.tax_total > 0 && `Includes ${inr(totals.tax_total)} GST`}
        />
        {totals.you_save > 0 && <p className="mt-4 rounded-lg bg-mint-soft px-3 py-2 text-center text-[13px] font-semibold text-mint-ink">You save {inr(totals.you_save)} on this order</p>}
        {children}
      </Card>
    </>
  );
}
