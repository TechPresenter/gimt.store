import type { ReactNode } from 'react';
import type { CartTotals } from '@/types/api';
import { cn } from '@/lib/cn';
import { inr, plural } from '@/lib/format';

export interface PriceRow {
  label: ReactNode;
  /** A number is money; negative amounts are shown in green as savings. */
  value: number | string;
}

/** Labelled amounts with a bold total, for the cart, checkout and orders. */
export function PriceRows({ rows, total, totalLabel, note, className }: { rows: PriceRow[]; total: number; totalLabel: string; note?: ReactNode; className?: string }) {
  return (
    <dl className={cn('space-y-2.5 text-sm', className)}>
      {rows.map(({ label, value }, i) => (
        <div key={i} className="flex items-baseline justify-between gap-4">
          <dt>{label}</dt>
          <dd className={cn('shrink-0 font-medium tabular-nums', value === 'Free' || (typeof value === 'number' && value < 0) ? 'text-mint-ink' : 'text-ink-900')}>
            {typeof value === 'number' ? inr(value) : value}
          </dd>
        </div>
      ))}
      <div className="border-t border-dashed border-line pt-3">
        <div className="flex items-baseline justify-between gap-4 text-ink-950">
          <dt className="text-base font-bold">{totalLabel}</dt>
          <dd className="text-xl font-bold tabular-nums">{inr(total)}</dd>
        </div>
        {note && <dd className="mt-0.5 text-xs text-ink-500">{note}</dd>}
      </div>
    </dl>
  );
}

interface CartRowsInput {
  totals: CartTotals;
  hasPhysical: boolean;
  couponCode?: string;
  /** "Delivery", or "Delivery (estimate)" while the PIN code is unknown. */
  deliveryLabel?: string;
}

export function cartRows({ totals: t, hasPhysical, couponCode, deliveryLabel = 'Delivery' }: CartRowsInput): PriceRow[] {
  return [
    { label: `Price (${plural(t.item_count, 'item')})`, value: t.mrp_total },
    ...(t.product_discount > 0 ? [{ label: 'Discount', value: -t.product_discount }] : []),
    ...(t.coupon_discount > 0 ? [{ label: `Coupon ${couponCode ?? ''}`.trim(), value: -t.coupon_discount }] : []),
    ...(hasPhysical ? [{ label: deliveryLabel, value: t.shipping_total || 'Free' }] : []),
    ...(t.cod_fee > 0 ? [{ label: 'Cash on delivery fee', value: t.cod_fee }] : []),
  ];
}
