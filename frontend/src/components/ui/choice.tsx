'use client';

import { Check } from 'lucide-react';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type'> {
  label: ReactNode;
  /** Muted text at the end of the row, e.g. a facet count. */
  note?: ReactNode;
  error?: string | null;
}

export function Checkbox({ label, note, error, className, ...props }: CheckboxProps) {
  const errorId = useId();
  return (
    <div className={className}>
      <label className={cn('group flex min-h-9 items-center gap-2.5 text-sm text-ink-600', props.disabled ? 'opacity-55' : 'hover:text-ink-900')}>
        <span className="relative flex size-[18px] shrink-0">
          <input
            {...props}
            type="checkbox"
            aria-invalid={!!error || undefined}
            aria-describedby={error ? errorId : undefined}
            className="peer size-full appearance-none rounded-[5px] border border-ink-500/50 bg-surface transition-colors checked:border-brand-600 checked:bg-brand-600 group-hover:border-brand-500 aria-invalid:border-rose"
          />
          <Check size={14} strokeWidth={3} aria-hidden className="pointer-events-none absolute inset-0 m-auto text-on-brand opacity-0 peer-checked:opacity-100" />
        </span>
        <span className="min-w-0 flex-1">{label}</span>
        {note !== undefined && <span className="shrink-0 text-xs text-ink-500">{note}</span>}
      </label>
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-[13px] font-medium text-rose">
          {error}
        </p>
      )}
    </div>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  hideLabel?: boolean;
  className?: string;
}

export function Switch({ checked, onChange, label, hint, disabled, hideLabel, className }: SwitchProps) {
  const id = useId();
  return (
    <div className={cn('flex items-start gap-3', className)}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50', checked ? 'bg-brand-600' : 'bg-ink-500/35')}
      >
        <span className={cn('absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-card transition-transform', checked && 'translate-x-5')} />
      </button>
      <span className={cn('min-w-0 pt-0.5', hideLabel && 'sr-only')}>
        <span id={`${id}-label`} className="block text-sm font-medium text-ink-900">
          {label}
        </span>
        {hint && (
          <span id={`${id}-hint`} className="mt-0.5 block text-[13px] text-ink-500">
            {hint}
          </span>
        )}
      </span>
    </div>
  );
}

export interface RadioOption<V extends string> {
  value: V;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  /** Right side: a price, badge or delivery date. */
  aside?: ReactNode;
  disabled?: boolean;
}

interface RadioCardsProps<V extends string> {
  /** Accessible group name; shown above the cards unless hideLegend. */
  legend: string;
  hideLegend?: boolean;
  options: RadioOption<V>[];
  value: V | null;
  onChange: (value: V) => void;
  className?: string;
}

/** One choice from a few, as bordered cards: addresses, delivery methods, payment methods. */
export function RadioCards<V extends string>({ legend, hideLegend, options, value, onChange, className }: RadioCardsProps<V>) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={cn('mb-2 text-[13px] font-semibold text-ink-900', hideLegend && 'sr-only')}>{legend}</legend>
      <div className={cn('grid gap-3', className)}>
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              'relative flex items-start gap-3 rounded-xl border bg-surface p-4 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-500',
              value === option.value ? 'border-brand-500 bg-brand-50/60 ring-1 ring-brand-500' : 'border-line',
              option.disabled ? 'opacity-60' : value !== option.value && 'hover:border-brand-300',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="mt-0.5 size-[18px] shrink-0 appearance-none rounded-full border border-ink-500/50 bg-surface outline-none checked:border-[5px] checked:border-brand-600"
            />
            {option.icon && <span className="shrink-0 text-brand-600">{option.icon}</span>}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-ink-900">{option.title}</span>
              {option.description && <span className="mt-0.5 block text-[13px] text-ink-500">{option.description}</span>}
            </span>
            {option.aside && <span className="shrink-0 text-sm font-semibold text-ink-900">{option.aside}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
