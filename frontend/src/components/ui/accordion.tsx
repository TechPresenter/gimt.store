import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface AccordionProps {
  items: { title: ReactNode; content: ReactNode; defaultOpen?: boolean }[];
  /** Give a name to keep only one item open at a time. */
  name?: string;
  /** Joined rows with dividers instead of separate cards. */
  flush?: boolean;
  className?: string;
}

/** Native <details>: works without JavaScript and is searchable with the browser's find. */
export function Accordion({ items, name, flush, className }: AccordionProps) {
  return (
    <div className={cn(flush ? 'divide-y divide-line' : 'space-y-3', className)}>
      {items.map((item, i) => (
        <details key={i} name={name} open={item.defaultOpen} className={cn('accordion-item group', !flush && 'rounded-xl border border-line bg-surface')}>
          <summary
            className={cn(
              'flex min-h-12 list-none items-center justify-between gap-4 text-[15px] font-semibold text-ink-900 hover:text-brand-700 [&::-webkit-details-marker]:hidden',
              flush ? 'py-3' : 'rounded-xl px-5 py-3.5',
            )}
          >
            {item.title}
            <ChevronDown size={18} aria-hidden className="shrink-0 text-ink-500 transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <div className={cn('text-ink-600', flush ? 'pb-4' : 'px-5 pb-5')}>{item.content}</div>
        </details>
      ))}
    </div>
  );
}
