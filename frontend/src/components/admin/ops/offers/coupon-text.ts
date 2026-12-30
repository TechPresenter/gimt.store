import { date, inr, number, percent } from '@/lib/format';

export interface CouponTerms {
  type: 'percent' | 'fixed' | 'free_shipping';
  value: number | null;
  max_discount: number | null;
  min_subtotal: number | null;
  first_order_only: boolean;
  per_user_limit: number | null;
  usage_limit: number | null;
  starts_at: string | null;
  ends_at: string | null;
}

/** "10% off up to ₹200" */
export function discountText({ type, value, max_discount }: Pick<CouponTerms, 'type' | 'value' | 'max_discount'>): string {
  if (type === 'free_shipping') return 'Free standard delivery';
  if (!value) return type === 'percent' ? '…% off' : '₹… off';
  return type === 'fixed' ? `${inr(value)} off` : `${percent(value, 2)} off${max_discount ? ` up to ${inr(max_discount)}` : ''}`;
}

/** "10% off up to ₹200 on orders above ₹499, for the first order only." */
export function couponSentence(coupon: CouponTerms, category: string | null): string {
  const scope = [category && `on ${category}`, coupon.min_subtotal ? `${category ? 'worth' : 'on orders of'} ${inr(coupon.min_subtotal)} or more` : !category && 'on every order'].filter(Boolean).join(' ');
  const limits = [
    coupon.first_order_only && 'for the first order only',
    !coupon.first_order_only && coupon.per_user_limit && `${coupon.per_user_limit === 1 ? 'once' : `${number(coupon.per_user_limit)} times`} per customer`,
    coupon.usage_limit && `for the first ${number(coupon.usage_limit)} uses`,
    coupon.starts_at && Date.parse(coupon.starts_at) > Date.now() && `from ${date(coupon.starts_at)}`,
    coupon.ends_at && `until ${date(coupon.ends_at)}`,
  ].filter(Boolean);
  return `${discountText(coupon)} ${scope}${limits.length ? `, ${limits.join(', ')}` : ''}.`;
}
