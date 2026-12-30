'use client';

import { Minus, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/cn';

interface QtyStepperProps {
  value: number;
  onChange: (qty: number) => void;
  max: number;
  /** Used in the button labels: "Increase quantity of Indian Polity". */
  name: string;
  /** Turns the minus button into a bin at quantity 1. */
  onRemove?: () => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}

export function QtyStepper({ value, onChange, max, name, onRemove, size = 'md', disabled, className }: QtyStepperProps) {
  const small = size === 'sm';
  const button = cn(
    'flex items-center justify-center text-ink-900 transition-colors first:rounded-l-[9px] last:rounded-r-[9px] hover:bg-brand-50 hover:text-brand-700 disabled:pointer-events-none disabled:text-ink-500/40',
    small ? 'size-8' : 'size-10',
  );
  const removes = value <= 1 && !!onRemove;
  return (
    <div role="group" aria-label={`Quantity of ${name}`} data-fast-clicks className={cn('inline-flex w-fit items-center rounded-[10px] border border-line bg-surface', className)}>
      <button
        type="button"
        className={button}
        disabled={disabled || (value <= 1 && !onRemove)}
        aria-label={removes ? `Remove ${name}` : `Decrease quantity of ${name}`}
        onClick={() => (removes ? onRemove() : onChange(value - 1))}
      >
        {removes ? <Trash2 size={15} /> : <Minus size={16} />}
      </button>
      <span aria-live="polite" className={cn('text-center font-semibold text-ink-900 tabular-nums', small ? 'w-7 text-[13px]' : 'w-9 text-sm')}>
        {value}
      </span>
      <button type="button" className={button} disabled={disabled || value >= max} aria-label={`Increase quantity of ${name}`} onClick={() => onChange(value + 1)}>
        <Plus size={16} />
      </button>
    </div>
  );
}
