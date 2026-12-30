import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { SmartLink } from './smart-link';

interface PaginationProps {
  page: number;
  totalPages: number;
  /** Link per page (listings, crawlable). */
  href?: (page: number) => string;
  /** Or a callback, for client-side lists. */
  onPage?: (page: number) => void;
  className?: string;
}

/** 1 … 4 [5] 6 … 20 */
function pageList(page: number, total: number): (number | null)[] {
  const wanted = [1, page - 1, page, page + 1, total].filter((p) => p >= 1 && p <= total);
  const pages = [...new Set(wanted)].sort((a, b) => a - b);
  return pages.flatMap((p, i) => {
    const gap = p - (pages[i - 1] ?? p);
    return gap === 2 ? [p - 1, p] : gap > 2 ? [null, p] : [p];
  });
}

export function Pagination({ page, totalPages, href, onPage, className }: PaginationProps) {
  if (totalPages <= 1) return null;

  const step = (target: number, label: string, content: ReactNode, extra = '') => {
    const current = target === page && extra === '';
    const disabled = target < 1 || target > totalPages;
    const classes = cn(
      'inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-[10px] border px-3 text-sm font-semibold transition-colors',
      current ? 'border-brand-600 bg-brand-600 text-on-brand' : 'border-line bg-surface text-ink-900 hover:border-brand-300 hover:text-brand-700',
      disabled && 'pointer-events-none opacity-45',
      extra,
    );
    if (href && !disabled) {
      return (
        <SmartLink href={href(target)} aria-label={label} aria-current={current ? 'page' : undefined} rel={extra ? (target > page ? 'next' : 'prev') : undefined} className={classes}>
          {content}
        </SmartLink>
      );
    }
    return (
      <button type="button" aria-label={label} aria-current={current ? 'page' : undefined} disabled={disabled} onClick={() => onPage?.(target)} className={classes}>
        {content}
      </button>
    );
  };

  return (
    <nav aria-label="Pages" className={cn('flex flex-wrap items-center justify-center gap-2', className)}>
      {step(page - 1, 'Previous page', <><ChevronLeft size={16} aria-hidden /><span className="max-sm:sr-only">Previous</span></>, 'pl-2')}
      {pageList(page, totalPages).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} aria-hidden className="px-1 text-ink-500">
            …
          </span>
        ) : (
          <span key={p} className={cn(p !== page && Math.abs(p - page) === 1 && 'max-sm:hidden')}>
            {step(p, `Page ${p}`, p)}
          </span>
        ),
      )}
      {step(page + 1, 'Next page', <><span className="max-sm:sr-only">Next</span><ChevronRight size={16} aria-hidden /></>, 'pr-2')}
    </nav>
  );
}
