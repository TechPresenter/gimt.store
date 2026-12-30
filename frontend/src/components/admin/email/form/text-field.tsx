'use client';

import { useRef, type ReactNode } from 'react';
import { TextBox } from '@/components/admin/design/controls/text-field';
import { Field } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { useMailForm } from './context';
import { VariableMenu } from './variable-menu';

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: ReactNode;
  error?: string;
  required?: boolean;
  max?: number;
  multiline?: boolean;
  placeholder?: string;
  /** false for texts that are the same in every mail. */
  variables?: boolean;
  aside?: ReactNode;
}

/** Text of a mail; values such as the name are inserted at the cursor. */
export function MailTextField({ label, value, onChange, help, error, required, max, multiline, placeholder, variables = true, aside }: TextFieldProps) {
  const { disabled } = useMailForm();
  const box = useRef<HTMLTextAreaElement>(null);

  function insert(token: string) {
    const start = box.current?.selectionStart ?? value.length;
    const end = box.current?.selectionEnd ?? start;
    const next = value.slice(0, start) + token + value.slice(end);
    if (max && next.length > max) return;
    onChange(next);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <Field
      label={label}
      hint={help}
      error={error}
      required={required}
      aside={
        <span className="flex h-6 items-center gap-1 self-center">
          {max !== undefined && value.length > max * 0.8 && <span className={cn('text-xs tabular-nums', value.length >= max ? 'font-semibold text-rose' : 'text-ink-500')}>{value.length} / {max}</span>}
          {aside}
          {variables && <VariableMenu label={label} onPick={insert} />}
        </span>
      }
    >
      <TextBox inputRef={box} value={value} onChange={onChange} multiline={multiline} maxLength={max} placeholder={placeholder} disabled={disabled} />
    </Field>
  );
}
