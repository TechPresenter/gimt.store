import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '@/lib/cn';

interface MovedProps {
  /** Places won; negative = lost. */
  places: number;
  className?: string;
}

/** A smaller place is a better one, so this counts places won instead of a percentage. Looks like <Delta plain>. */
export function Moved({ places, className }: MovedProps) {
  const rounded = Math.round(places * 10) / 10;
  const Arrow = !rounded ? Minus : rounded > 0 ? ArrowUpRight : ArrowDownRight;
  const look = !rounded ? 'text-ink-600' : rounded > 0 ? 'text-mint-ink' : 'text-rose-ink';
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-0.5 text-xs leading-4 font-semibold whitespace-nowrap tabular-nums', look, className)}>
      <Arrow size={13} strokeWidth={2.5} aria-hidden />
      {Math.abs(rounded)}
      <span className="sr-only">{rounded > 0 ? ' places up' : rounded < 0 ? ' places down' : ' places, the same as before'}</span>
    </span>
  );
}
