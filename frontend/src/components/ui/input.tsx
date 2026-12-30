'use client';

import { ChevronDown, Eye, EyeOff } from 'lucide-react';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useFieldProps } from './field';

/** 16px text on phones stops iOS from zooming into the field. */
const CONTROL =
  'control w-full rounded-field border border-line bg-surface text-base text-ink-900 transition-colors placeholder:text-ink-500/75 hover:border-brand-300 focus:border-brand-500 focus:outline-2 focus:outline-offset-0 focus:outline-brand-500/25 disabled:cursor-not-allowed disabled:bg-soft disabled:text-ink-500 aria-invalid:border-rose aria-invalid:focus:outline-rose/20 md:text-sm';

interface InputProps extends ComponentProps<'input'> {
  /** Icon or short text inside the field. */
  leading?: ReactNode;
  trailing?: ReactNode;
}

export function Input({ leading, trailing, className, ...props }: InputProps) {
  const field = useFieldProps(props);
  const input = <input {...props} {...field} className={cn(CONTROL, 'h-(--field-h,2.75rem) px-3.5', !!leading && 'pl-10', !!trailing && 'pr-11', !leading && !trailing && className)} />;
  if (!leading && !trailing) return input;
  return (
    <div className={cn('relative', className)}>
      {leading && <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-ink-500">{leading}</span>}
      {input}
      {trailing && <span className="absolute inset-y-0 right-1.5 flex items-center">{trailing}</span>}
    </div>
  );
}

export function PasswordInput(props: Omit<InputProps, 'type' | 'trailing'>) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      autoComplete="current-password"
      {...props}
      type={visible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="flex size-9 items-center justify-center rounded-lg text-ink-500 hover:text-brand-700"
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      }
    />
  );
}

export function Textarea({ className, rows = 4, ...props }: ComponentProps<'textarea'>) {
  return <textarea rows={rows} {...props} {...useFieldProps(props)} className={cn(CONTROL, 'min-h-24 px-3.5 py-2.5', className)} />;
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps extends ComponentProps<'select'> {
  options?: readonly (SelectOption | string)[];
  /** First, empty choice. */
  placeholder?: string;
}

/** Native select. Pass `options`, or <option>/<optgroup> children. */
export function Select({ options, placeholder, className, children, ...props }: SelectProps) {
  return (
    <div className={cn('relative', className)}>
      <select {...props} {...useFieldProps(props)} className={cn(CONTROL, 'h-(--field-h,2.75rem) appearance-none truncate pr-10 pl-3.5')}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options?.map((option) => {
          const { value, label, disabled } = typeof option === 'string' ? { value: option, label: option, disabled: false } : option;
          return (
            <option key={value} value={value} disabled={disabled}>
              {label}
            </option>
          );
        })}
        {children}
      </select>
      <ChevronDown size={18} aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-500" />
    </div>
  );
}
