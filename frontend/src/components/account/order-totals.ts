import type { OrderDetail } from '@/types/api';
import type { PriceRow } from '@/components/cart/price-rows';
import { inr, plural } from '@/lib/format';

export const orderRows = (o: OrderDetail): PriceRow[] => [
  { label: `Price (${plural(o.item_count, 'item')})`, value: o.mrp_total },
  ...(o.mrp_total > o.subtotal ? [{ label: 'Discount', value: o.subtotal - o.mrp_total }] : []),
  ...(o.coupon_discount > 0 ? [{ label: `Coupon ${o.coupon_code ?? ''}`.trim(), value: -o.coupon_discount }] : []),
  ...(o.address ? [{ label: o.shipping_method ?? 'Delivery', value: o.shipping_total || 'Free' }] : []),
  ...(o.cod_fee > 0 ? [{ label: 'Cash on delivery fee', value: o.cod_fee }] : []),
];

/** What happens to the money of a cancelled or returned order; null when nothing was paid. */
export function refundText(o: OrderDetail): string | null {
  if (o.refunded_total > 0) return `${inr(o.refunded_total)} was refunded.`;
  if (o.payment_status !== 'paid') return null;
  return o.placed_at ? 'We will refund your payment.' : 'Your payment reached us after the order was closed. We will refund the full amount.';
}
