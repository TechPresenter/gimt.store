import { Star } from 'lucide-react';
import { cn } from '@/lib/cn';
import { number } from '@/lib/format';

interface RatingProps {
  value: number;
  /** Number of ratings, shown in brackets. */
  count?: number;
  size?: number;
  className?: string;
}

/** One star, the average and the count: ★ 4.7 (12,430). For cards. */
export function Rating({ value, count, size = 16, className }: RatingProps) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[13px] text-ink-600', className)}>
      <Star size={size} aria-hidden className="shrink-0 fill-star text-star" />
      <span className="sr-only">Rated {value.toFixed(1)} out of 5{count !== undefined && ` from ${number(count)} ratings`}</span>
      <span aria-hidden>
        {value.toFixed(1)}
        {count !== undefined && ` (${number(count)})`}
      </span>
    </span>
  );
}

/** Five stars with a partial fill. For product pages and reviews. */
export function Stars({ value, size = 18, className }: Omit<RatingProps, 'count'>) {
  const row = (filled: boolean) =>
    Array.from({ length: 5 }, (_, i) => <Star key={i} size={size} aria-hidden className={cn('shrink-0', filled ? 'fill-star text-star' : 'fill-line text-line')} />);
  return (
    <span role="img" aria-label={`${value.toFixed(1)} out of 5 stars`} className={cn('relative inline-flex', className)}>
      <span className="flex">{row(false)}</span>
      <span className="absolute inset-y-0 left-0 flex overflow-hidden" style={{ width: `${(Math.min(5, Math.max(0, value)) / 5) * 100}%` }}>
        {row(true)}
      </span>
    </span>
  );
}
