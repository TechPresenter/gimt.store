import { cn } from '@/lib/cn';
import { inr } from '@/lib/format';

interface PriceProps {
  price: number;
  mrp: number;
  discountPercent: number;
  size?: 'sm' | 'md' | 'lg';
  /** "minus": pink -25% as on cards. "off": green 25% OFF as on the deal card. */
  pill?: 'minus' | 'off' | 'none';
  className?: string;
}

const SIZES = {
  sm: { gap: 'gap-x-1', price: 'text-base tracking-[-0.02em]', mrp: 'text-[11.5px]', pill: 'px-1 py-0.5 text-[10.5px]' },
  md: { gap: 'gap-x-2', price: 'text-lg', mrp: 'text-[13px]', pill: 'px-2 py-0.5 text-xs' },
  lg: { gap: 'gap-x-2', price: 'text-[28px]', mrp: 'text-base', pill: 'px-2.5 py-1 text-sm' },
} as const;

export function Price({ price, mrp, discountPercent, size = 'sm', pill = 'minus', className }: PriceProps) {
  const style = SIZES[size];
  const reduced = mrp > price;
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-y-1 leading-none', style.gap, className)}>
      <span className={cn('font-bold text-ink-950', style.price)}>
        {reduced && <span className="sr-only">Price </span>}
        {inr(price)}
      </span>
      {reduced && (
        <s className={cn('text-ink-500', style.mrp)}>
          <span className="sr-only">MRP </span>
          {inr(mrp)}
        </s>
      )}
      {reduced && discountPercent > 0 && pill !== 'none' && (
        <span data-card-part="discount" data-badge={pill === 'minus' ? 'rose' : 'mint'} className={cn('rounded-badge font-semibold', style.pill, pill === 'minus' ? 'bg-rose-soft text-rose-ink' : 'bg-mint-soft text-mint-ink')}>
          {pill === 'minus' ? `-${discountPercent}%` : `${discountPercent}% OFF`}
        </span>
      )}
    </span>
  );
}
