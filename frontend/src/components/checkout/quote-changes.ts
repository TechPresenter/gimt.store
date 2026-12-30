import type { CheckoutQuote } from '@/types/api';
import { inr } from '@/lib/format';

/** What is different between the quote the customer saw and the current one, in sentences. */
export function quoteChanges(before: CheckoutQuote, after: CheckoutQuote): string[] {
  const [was, now] = [before.cart, after.cart];
  const changes: string[] = [];

  for (const item of now.items) {
    const old = was.items.find((i) => i.product.id === item.product.id);
    const { name, price } = item.product;
    if (item.issue) changes.push(`${name}: ${item.issue.charAt(0).toLowerCase()}${item.issue.slice(1)}.`);
    if (!old) changes.push(`${name} was added to your cart.`);
    else {
      if (old.product.price !== price) changes.push(`${name} now costs ${inr(price)} instead of ${inr(old.product.price)}.`);
      if (old.qty !== item.qty) changes.push(`${name}: the quantity is now ${item.qty} instead of ${old.qty}.`);
    }
  }
  for (const { product } of was.items) {
    if (!now.items.some((i) => i.product.id === product.id)) changes.push(`${product.name} is no longer in your cart.`);
  }

  if (was.coupon && !now.coupon) changes.push(`Coupon ${was.coupon.code} no longer applies. ${now.coupon_message ?? ''}`.trim());
  else if (was.coupon && now.coupon && was.totals.coupon_discount !== now.totals.coupon_discount) {
    changes.push(`Your coupon now saves ${inr(now.totals.coupon_discount)} instead of ${inr(was.totals.coupon_discount)}.`);
  }
  const fee = (label: string, old: number, current: number) => {
    if (old !== current) changes.push(`${label} is now ${current ? inr(current) : 'free'} instead of ${old ? inr(old) : 'free'}.`);
  };
  fee('Delivery', was.totals.shipping_total, now.totals.shipping_total);
  fee('The cash on delivery fee', was.totals.cod_fee, now.totals.cod_fee);
  return changes;
}
