'use client';

import { CircleAlert } from 'lucide-react';
import { createContext, use, useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface FieldContextValue {
  id: string;
  describedBy?: string;
  invalid: boolean;
  required: boolean;
}
const FieldContext = createContext<FieldContextValue | null>(null);

interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  /** Message to show; marks the control invalid. */
  error?: string | null;
  required?: boolean;
  /** Keeps the label for screen readers only. */
  hideLabel?: boolean;
  /** Right side of the label row, e.g. a "Forgot password?" link. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Label, hint and error around one control. Inputs inside pick up id, aria-describedby and aria-invalid. */
export function Field({ label, hint, error, required = false, hideLabel, aside, className, children }: FieldProps) {
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('min-w-0', className)}>
      <div className={cn('mb-1.5 flex items-baseline justify-between gap-3', hideLabel && !aside && 'sr-only')}>
        <label htmlFor={id} className={cn('text-[13px] font-semibold text-ink-900', hideLabel && 'sr-only')}>
          {label}
          {required && (
            <span aria-hidden className="ml-0.5 text-rose">
              *
            </span>
          )}
        </label>
        {aside}
      </div>
      <FieldContext value={{ id, describedBy, invalid: !!error, required }}>{children}</FieldContext>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium text-rose">
          <CircleAlert size={15} aria-hidden className="mt-0.5 shrink-0" />
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-ink-500">
          {hint}
        </p>
      )}
    </div>
  );
}

/** For a second control inside a <Field>, such as the search box of its list: it has a name of its own and no share in the error. */
export const NotOfField = ({ children }: { children: ReactNode }) => <FieldContext value={null}>{children}</FieldContext>;

/** Props a control takes from the surrounding <Field>. Spread after its own props. */
export function useFieldProps(own: { id?: string; required?: boolean }) {
  const field = use(FieldContext);
  if (!field) return {};
  return {
    id: own.id ?? field.id,
    required: own.required ?? field.required,
    'aria-describedby': field.describedBy,
    'aria-invalid': field.invalid || undefined,
  };
}
