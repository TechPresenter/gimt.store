'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface ViewSwitchProps<V extends string> {
  /** Accessible name of the group. */
  label: string;
  value: V;
  options: readonly { value: V; label: string; icon?: ReactNode }[];
  onChange: (value: V) => void;
  /** Only the icons; the names are read out and shown as a tooltip. */
  iconsOnly?: boolean;
  className?: string;
}

/** Choice between two to five views of the same thing, e.g. the parts of a card. */
export function ViewSwitch<V extends string>({ label, value, options, onChange, iconsOnly, className }: ViewSwitchProps<V>) {
  return (
    <div role="group" aria-label={label} className={cn('scrollbar-none inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[10px] bg-tile-7 p-0.75', className)}>
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            aria-label={iconsOnly ? option.label : undefined}
            title={iconsOnly ? option.label : undefined}
            onClick={() => onChange(option.value)}
            className={cn('flex min-h-7.5 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold whitespace-nowrap transition focus-visible:-outline-offset-2 [&_svg]:size-4', on ? 'bg-surface text-ink-950 shadow-[0_1px_3px_rgb(16_17_46/0.14)]' : 'text-ink-600 hover:text-ink-950')}
          >
            {option.icon}
            {!iconsOnly && option.label}
          </button>
        );
      })}
    </div>
  );
}
