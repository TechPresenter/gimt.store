'use client';

import { BadgePercent, ChevronDown, TicketPercent, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Cart, PublicCoupon } from '@/types/api';
import { useCart } from '@/components/providers/cart';
import { Feature } from '@/components/providers/features';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { date, inr } from '@/lib/format';
import { useApi, useSubmit } from '@/lib/use-api';

function CouponRow({ coupon, subtotal, pending, onApply }: { coupon: PublicCoupon; subtotal: number; pending: boolean; onApply: () => void }) {
  const missing = Math.max(0, coupon.min_subtotal - subtotal);
  return (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0">
        <p>
          <span className="rounded-md border border-dashed border-brand-300 bg-brand-50 px-2 py-0.5 text-xs font-bold tracking-wide text-brand-700">{coupon.code}</span>
        </p>
        <p className="mt-1.5 text-[13px] font-semibold text-ink-900">{coupon.title}</p>
        {coupon.description && <p className="text-xs text-ink-500">{coupon.description}</p>}
        <p className="mt-0.5 text-xs text-ink-500">
          {missing > 0 ? <span className="font-semibold text-amber-ink">Add products worth {inr(missing)} more to use it</span> : coupon.ends_at && `Valid till ${date(coupon.ends_at)}`}
        </p>
      </div>
      <Button size="sm" variant="outline" disabled={missing > 0 || pending} onClick={onApply} aria-label={`Apply coupon ${coupon.code}`}>
        Apply
      </Button>
    </li>
  );
}

interface CouponBoxProps {
  cart: Cart;
  /** Runs after a coupon was applied or removed. */
  onChange?: () => void;
}

/** Applied coupon, code field and the public coupons. */
export const CouponBox = (props: CouponBoxProps) => (
  <Feature name="coupons">
    <Card>
      <Coupons {...props} />
    </Card>
  </Feature>
);

function Coupons({ cart, onChange }: CouponBoxProps) {
  const toast = useToast();
  const { applyCoupon, removeCoupon } = useCart();
  const [code, setCode] = useState('');
  const [open, setOpen] = useState(false);
  const { data: all } = useApi<PublicCoupon[]>('/coupons');
  const apply = useSubmit(applyCoupon, (next) => {
    setCode('');
    setOpen(false);
    if (next.coupon) toast.success(next.coupon.discount > 0 ? `Coupon applied. You save ${inr(next.coupon.discount)}.` : 'Coupon applied.');
    onChange?.();
  });
  const removal = useSubmit(removeCoupon, onChange);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (code.trim()) void apply.run(code.trim().toUpperCase());
  }

  const coupons = (all ?? []).filter((c) => c.code !== cart.coupon?.code);
  return (
    <section aria-label="Coupons">
      <h2 className="flex items-center gap-2 text-[15px]">
        <TicketPercent size={19} aria-hidden className="text-brand-600" />
        Coupons
      </h2>
      {cart.coupon ? (
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-mint/25 bg-mint-soft/60 py-2 pr-2 pl-3.5">
          <BadgePercent size={20} aria-hidden className="shrink-0 text-mint" />
          <div className="min-w-0 flex-1 text-[13px] text-ink-900">
            <p className="font-bold">{cart.coupon.code} applied</p>
            <p className="text-ink-600">{cart.coupon.discount > 0 ? `You save ${inr(cart.coupon.discount)}` : cart.coupon.title}</p>
          </div>
          <IconButton size="md" label={`Remove coupon ${cart.coupon.code}`} icon={<X size={18} />} loading={removal.pending} onClick={() => void removal.run()} />
        </div>
      ) : (
        <>
          {cart.coupon_message && (
            <Alert
              tone="warning"
              title="Your coupon does not apply any more"
              className="mt-3"
              action={<IconButton size="sm" label="Remove this coupon" icon={<X size={16} />} loading={removal.pending} onClick={() => void removal.run()} />}
            >
              {cart.coupon_message}
            </Alert>
          )}
          <form onSubmit={submit} className="mt-3 flex items-start gap-2" noValidate>
            <Field label="Coupon code" hideLabel error={apply.error?.message} className="flex-1">
              <Input
                name="coupon"
                value={code}
                placeholder="Enter a coupon code"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={30}
                className="uppercase placeholder:normal-case"
                onChange={(e) => {
                  setCode(e.target.value);
                  apply.reset();
                }}
              />
            </Field>
            <Button type="submit" variant="outline" loading={apply.pending} disabled={!code.trim()} className="min-h-11">
              Apply
            </Button>
          </form>
        </>
      )}
      {coupons.length > 0 && (
        <>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 flex min-h-9 items-center gap-1 text-[13px] font-semibold text-brand-700 hover:text-brand-900">
            {open ? 'Hide coupons' : `See ${coupons.length} available ${coupons.length === 1 ? 'coupon' : 'coupons'}`}
            <ChevronDown size={16} aria-hidden className={cn('transition-transform', open && 'rotate-180')} />
          </button>
          {open && (
            <ul className="animate-fade-up divide-y divide-line border-t border-line">
              {coupons.map((c) => (
                <CouponRow key={c.code} coupon={c} subtotal={cart.totals.subtotal} pending={apply.pending} onApply={() => void apply.run(c.code)} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
