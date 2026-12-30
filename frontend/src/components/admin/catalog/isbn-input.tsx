'use client';

import { CircleCheck, CircleAlert } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';
import { checkIsbn } from './isbn';

interface IsbnInputProps {
  value: string | null;
  onChange(value: string | null): void;
  disabled?: boolean;
  label?: string;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}

/** ISBN box that checks the check digit while someone types. */
export function IsbnInput({ value, onChange, label, className, ...props }: IsbnInputProps) {
  const { ok, message } = checkIsbn(value);
  return (
    <div className={className}>
      <Input
        {...props}
        aria-label={label}
        value={value ?? ''}
        inputMode="numeric"
        autoComplete="off"
        maxLength={25}
        onChange={(e) => onChange(e.target.value || null)}
        trailing={message && (ok ? <CircleCheck size={18} aria-hidden className="mr-1.5 text-mint" /> : <CircleAlert size={18} aria-hidden className="mr-1.5 text-amber-ink" />)}
      />
      {message && (
        <p role="status" className={cn('mt-1 text-xs font-medium', ok ? 'text-mint-ink' : 'text-amber-ink')}>
          {message}
        </p>
      )}
    </div>
  );
}
