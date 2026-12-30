import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Hint } from './hint';

interface ChartCardProps {
  /** For links to this card. */
  id?: string;
  title: string;
  /** A fact about what is shown, e.g. when it was measured. Not an explanation. */
  description?: ReactNode;
  /** One or two sentences behind a small "i" beside the title. */
  help?: string;
  /** Lucide icon; its size comes from here. */
  icon?: ReactNode;
  /** "View all" link. */
  viewAll?: string;
  /** Control on the right, e.g. a range select. */
  action?: ReactNode;
  /** Below the content, on a line of its own. */
  footer?: ReactNode;
  /** No padding around the content, for tables. */
  flush?: boolean;
  className?: string;
  children: ReactNode;
}

/** Panel with a heading for charts and short lists. */
export function ChartCard({ id, title, description, help, icon, viewAll, action, footer, flush, className, children }: ChartCardProps) {
  return (
    <section id={id} aria-label={title} className={cn('flex scroll-mt-20 min-w-0 flex-col rounded-panel border border-panel-line bg-surface shadow-card', className)}>
      <header className={cn('flex items-center justify-between gap-x-4 gap-y-2.5 px-5 pt-4 pb-3.5', !!action && 'flex-wrap')}>
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && (
            <span aria-hidden className="shrink-0 text-accent [&_svg]:size-5">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex min-h-6 items-center gap-1.5">
              <h2 className="font-body text-[16.5px] leading-tight font-bold tracking-[-0.01em] text-ink-950">{title}</h2>
              {help && <Hint label={title} text={help} />}
            </div>
            {description && <p className="text-[13px] leading-snug text-ink-500">{description}</p>}
          </div>
        </div>
        {action}
        {viewAll && (
          <Link href={viewAll} aria-label={`View all: ${title}`} className={cn('group/all inline-flex min-h-6 shrink-0 items-center gap-1.5 rounded text-sm font-semibold text-brand-700 hover:underline', !!action && 'max-sm:ml-auto')}>
            View all <ArrowRight size={15} aria-hidden className="transition-transform group-hover/all:translate-x-0.5" />
          </Link>
        )}
      </header>
      <div className={cn('flex min-h-0 flex-1 flex-col', !flush && 'px-5 pb-5')}>{children}</div>
      {footer && <footer className="border-t border-line px-5 py-3 text-[13px] text-ink-600">{footer}</footer>}
    </section>
  );
}
