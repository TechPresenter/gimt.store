import { TicketPercent } from 'lucide-react';
import type { PublicCoupon } from '@/types/api';
import { CopyButton } from '@/components/ui/copy-button';
import { inr } from '@/lib/format';
import { routes } from '@/lib/urls';
import { ViewAllLink } from '@/components/ui/section-heading';

const SHOWN = 3;

/** Public codes. Whether one fits the cart is checked in the cart, so nothing is promised here. */
export function Coupons({ coupons, digital }: { coupons: PublicCoupon[]; digital: boolean }) {
  const useful = coupons.filter((c) => !(digital && c.type === 'free_shipping')).slice(0, SHOWN);
  if (!useful.length) return null;
  return (
    <section aria-labelledby="coupons-title">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="coupons-title" className="flex items-center gap-2 text-sm">
          <TicketPercent size={18} aria-hidden className="text-rose" /> Coupons you can try
        </h2>
        <ViewAllLink href={routes.offers}>All offers</ViewAllLink>
      </div>
      <ul className="space-y-2">
        {useful.map((c) => (
          <li key={c.code} className="flex items-center gap-3 rounded-xl border border-dashed border-brand-300 bg-brand-50/50 py-2 pr-1.5 pl-3.5">
            <div className="min-w-0 flex-1 text-[13px]">
              <p className="font-semibold text-ink-900">{c.title}</p>
              <p className="text-ink-500">{c.min_subtotal > 0 ? `On orders of ${inr(c.min_subtotal)} or more` : 'On any order'}</p>
            </div>
            <CopyButton text={c.code} label={c.code} className="shrink-0" />
          </li>
        ))}
      </ul>
    </section>
  );
}
