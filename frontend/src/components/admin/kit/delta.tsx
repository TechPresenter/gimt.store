import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '@/lib/cn';
import { percent } from '@/lib/format';

interface DeltaProps {
  /** Percent against the period before. */
  value: number;
  /** Less is better: bounce rate, returns, position in search results. */
  inverse?: boolean;
  /** Without the coloured ground, for rows of tables. */
  plain?: boolean;
  className?: string;
}

/** Change in percent. Green is good, red is bad; arrow and sign say the same without colour. */
export function Delta({ value, inverse, plain, className }: DeltaProps) {
  const flat = Math.abs(value) < 0.05;
  const good = value > 0 !== !!inverse;
  const Arrow = flat ? Minus : value > 0 ? ArrowUpRight : ArrowDownRight;
  const look = flat ? 'text-ink-600 bg-tile-7' : good ? 'text-mint-ink bg-mint-soft' : 'text-rose-ink bg-rose-soft';
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-0.5 rounded-full text-xs leading-4 font-semibold whitespace-nowrap tabular-nums', plain ? 'bg-transparent!' : 'py-0.5 pr-2 pl-1.5', look, className)}>
      <Arrow size={13} strokeWidth={2.5} aria-hidden />
      {!flat && value > 0 && '+'}
      {flat ? '0%' : percent(value, Math.abs(value) < 100 ? 1 : 0)}
    </span>
  );
}
