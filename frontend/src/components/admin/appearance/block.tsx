'use client';

import { ChevronDown, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface BlockProps {
  /** Links and the search lead here. */
  id?: string;
  Icon: LucideIcon;
  title: string;
  text?: ReactNode;
  /** At the right of the title: a switch or a small button. */
  action?: ReactNode;
  /** With `onOpen` the title opens and closes the block. */
  isOpen?: boolean;
  onOpen?: (open: boolean) => void;
  className?: string;
  children?: ReactNode;
}

/** One topic of a tab: coloured sign, title, a sentence and its settings. */
export function Block({ id, Icon, title, text, action, isOpen = true, onOpen, className, children }: BlockProps) {
  const head = (
    <>
      <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-linear-135 from-(--tone-from) to-(--tone-to) text-white">
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] leading-snug font-bold text-ink-950">{title}</span>
        {text && <span className="block text-[13px] leading-snug font-normal text-wrap text-ink-500">{text}</span>}
      </span>
    </>
  );
  return (
    <section id={id} tabIndex={-1} aria-label={title} className={cn('min-w-0 rounded-2xl border border-line bg-surface shadow-card outline-none', className)}>
      <div className="flex flex-wrap items-center gap-x-2 pr-3">
        <h2 className="min-w-0 flex-1 basis-52">
          {onOpen ? (
            <button type="button" aria-expanded={isOpen} onClick={() => onOpen(!isOpen)} className="flex min-h-15 w-full items-center gap-3 rounded-2xl py-3 pl-3.5 text-left focus-visible:-outline-offset-2">
              {head}
            </button>
          ) : (
            <span className="flex min-h-15 items-center gap-3 py-3 pl-3.5">{head}</span>
          )}
        </h2>
        {action && <div className="ml-auto flex shrink-0 items-center gap-1 py-2">{action}</div>}
        {/* The title is the button for the keyboard and screen readers. */}
        {onOpen && (
          <button type="button" tabIndex={-1} aria-hidden onClick={() => onOpen(!isOpen)} className="flex size-7 shrink-0 items-center justify-center text-ink-500">
            <ChevronDown size={18} className={cn('transition-transform duration-200', !isOpen && '-rotate-90')} />
          </button>
        )}
        {!onOpen && !isOpen && <span aria-hidden className="size-7 shrink-0" />}
      </div>
      {isOpen && children && <div className="border-t border-line px-3.5 pt-4 pb-4.5">{children}</div>}
    </section>
  );
}

/** Blocks below each other beside the preview, in two columns where there is room. */
export const Blocks = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className="@container">
    <div className={cn('grid grid-cols-1 items-start gap-3.5 @3xl:grid-cols-2', className)}>{children}</div>
  </div>
);

/** Across both columns. */
export const WIDE = '@3xl:col-span-2';
