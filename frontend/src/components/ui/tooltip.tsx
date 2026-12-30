'use client';

import { cloneElement, useId, useState, type ReactElement } from 'react';
import { cn } from '@/lib/cn';

interface TooltipProps {
  text: string;
  side?: 'top' | 'bottom';
  /** One focusable element. */
  children: ReactElement<{ 'aria-describedby'?: string }>;
}

/** Short extra text on hover and keyboard focus. Never the only place for something important. */
export function Tooltip({ text, side = 'top', children }: TooltipProps) {
  const id = useId();
  const [dismissed, setDismissed] = useState(false);
  return (
    <span
      className="group/tip relative inline-flex"
      onKeyDown={(e) => e.key === 'Escape' && setDismissed(true)}
      onMouseEnter={() => setDismissed(false)}
      onFocus={() => setDismissed(false)}
    >
      {cloneElement(children, { 'aria-describedby': id })}
      <span
        role="tooltip"
        id={id}
        className={cn(
          'pointer-events-none invisible absolute left-1/2 z-40 w-max max-w-60 -translate-x-1/2 rounded-lg bg-ink-900 px-2.5 py-1.5 text-xs font-medium text-surface opacity-0 transition-opacity duration-150',
          side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
          !dismissed && 'group-focus-within/tip:visible group-focus-within/tip:opacity-100 group-hover/tip:visible group-hover/tip:opacity-100',
        )}
      >
        {text}
      </span>
    </span>
  );
}
