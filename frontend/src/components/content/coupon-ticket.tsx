import { TicketPercent, Truck } from 'lucide-react';
import type { PublicCoupon } from '@/types/api';
import { CopyButton } from '@/components/ui/copy-button';
import { date, inr, percent } from '@/lib/format';

const worth = ({ type, value }: PublicCoupon) => (type === 'percent' ? `${percent(value)} off` : type === 'fixed' ? `${inr(value)} off` : 'Free delivery');

/** Coupon drawn as a tear-off ticket, with its code ready to copy. */
export function CouponTicket({ coupon }: { coupon: PublicCoupon }) {
  const { code, title, description, type, max_discount, min_subtotal, ends_at } = coupon;
  const Symbol = type === 'free_shipping' ? Truck : TicketPercent;
  const terms = description ?? [min_subtotal > 0 && `On orders of ${inr(min_subtotal)} or more`, max_discount && `Up to ${inr(max_discount)}`].filter(Boolean).join(' · ');
  return (
    <article className="flex h-full overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <div className="relative flex w-[92px] shrink-0 flex-col items-center justify-center gap-1 bg-linear-to-b from-(--p-5b14d6,#5b14d6) to-(--p-6d28d9,#6d28d9) px-2 text-center text-white">
        <Symbol size={24} aria-hidden />
        <span className="text-[17px] leading-tight font-extrabold">{worth(coupon)}</span>
        <span aria-hidden className="absolute -top-2.5 -right-2.5 size-5 rounded-full border border-line bg-page" />
        <span aria-hidden className="absolute -right-2.5 -bottom-2.5 size-5 rounded-full border border-line bg-page" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col border-l-2 border-dashed border-brand-200 p-3.5">
        <h3 className="text-[15px] leading-snug font-bold text-ink-950">{title}</h3>
        {terms && <p className="mt-0.5 text-[13px] leading-snug">{terms}</p>}
        {ends_at && <p className="mt-1 text-xs text-ink-500">Valid till {date(ends_at)}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-2.5">
          <code className="truncate rounded-md border border-dashed border-brand-300 bg-brand-50 px-2.5 py-1 font-sans text-[13px] font-bold tracking-wide text-brand-800">{code}</code>
          <CopyButton text={code} label="Copy" className="min-h-10" />
        </div>
      </div>
    </article>
  );
}
