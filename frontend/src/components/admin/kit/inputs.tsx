'use client';

import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, IconButton } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fromLocalInput, toLocalInput } from '@/lib/admin/dates';
import { slugify } from '@/lib/admin/slug';
import { cn } from '@/lib/cn';
import { Chip } from './entity-picker';

/*
 * Controls with `value` and `onChange(value)`, made for <FormField>. onChange is written as a method on purpose:
 * a field of type number then accepts a control that may also report null while it is empty, and the API answers "required".
 */
interface ControlProps {
  /** Accessible name outside a <Field>. */
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

interface NumberInputProps extends ControlProps {
  value: number | null;
  onChange(value: number | null): void;
  /** Digits after the point; 0 = whole numbers. */
  decimals?: number;
  negative?: boolean;
  leading?: ReactNode;
  /** Unit at the end: "g", "%", "days". */
  unit?: string;
}

const toNumber = (text: string) => (/\d/.test(text) ? Number(text) : null);

/** Text box that only takes numbers; empty is null. No arrows or wheel, which change prices by accident. */
export function NumberInput({ value, onChange, decimals = 0, negative, leading, unit, label, placeholder, disabled, className }: NumberInputProps) {
  const [text, setText] = useState(value === null ? '' : String(value));
  if (toNumber(text) !== value) setText(value === null ? '' : String(value));
  const allowed = new RegExp(`^${negative ? '-?' : ''}\\d{0,10}${decimals ? `(\\.\\d{0,${decimals}})?` : ''}$`);

  return (
    <Input
      inputMode={decimals ? 'decimal' : 'numeric'}
      autoComplete="off"
      aria-label={label}
      value={text}
      placeholder={placeholder}
      disabled={disabled}
      leading={leading}
      trailing={unit && <span className="pr-2 text-sm text-ink-500">{unit}</span>}
      className={className}
      onChange={(e) => {
        const next = e.target.value.replace(/[\s,₹]/g, '');
        if (!allowed.test(next)) return;
        setText(next);
        onChange(toNumber(next));
      }}
    />
  );
}

/** Rupees with up to two decimals. */
export const MoneyInput = (props: Omit<NumberInputProps, 'decimals' | 'leading' | 'negative'>) => <NumberInput {...props} decimals={2} leading={<span className="font-medium text-ink-900">₹</span>} />;

interface DateInputProps extends ControlProps {
  /** YYYY-MM-DD */
  value: string | null;
  onChange(value: string | null): void;
  min?: string;
  max?: string;
}
export const DateInput = ({ value, onChange, label, placeholder: _, ...props }: DateInputProps) => (
  <Input {...props} type="date" aria-label={label} value={value?.slice(0, 10) ?? ''} onChange={(e) => onChange(e.target.value || null)} />
);

/** Date and time in Indian time, whatever the time zone of the computer. The value is an ISO date with +05:30. */
export const DateTimeInput = ({ value, onChange, label, placeholder: _, ...props }: Omit<DateInputProps, 'min' | 'max'>) => (
  <Input {...props} type="datetime-local" aria-label={label} value={toLocalInput(value)} onChange={(e) => onChange(fromLocalInput(e.target.value))} />
);

interface SlugInputProps extends ControlProps {
  value: string;
  onChange(value: string): void;
  /** The name the address is made from while this field is empty. */
  from: string;
  /** Start of the address: "/product/" */
  prefix: string;
}

/** Web address of a page. Empty means: the server makes it from the name. */
export function SlugInput({ value, onChange, from, prefix, label, disabled, className }: SlugInputProps) {
  return (
    <div className={className}>
      <Input
        aria-label={label}
        value={value}
        placeholder={slugify(from) || 'made-from-the-name'}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-'))}
        onBlur={() => onChange(slugify(value))}
        trailing={value && !disabled && <IconButton size="sm" label="Make it from the name again" icon={<RotateCcw size={15} />} onClick={() => onChange('')} />}
      />
      <p className="mt-1 text-xs break-all text-ink-500">
        {prefix}
        <span className="font-medium text-ink-900">{slugify(value || from) || '…'}</span>
      </p>
    </div>
  );
}

interface TagsInputProps extends ControlProps {
  value: string[];
  onChange(value: string[]): void;
}

/** Short words as chips. Enter or a comma adds one, Backspace in the empty box removes the last. */
export function TagsInput({ value, onChange, label, placeholder = 'Type and press Enter', disabled, className }: TagsInputProps) {
  const [text, setText] = useState('');

  function add(raw: string) {
    const fresh = raw.split(',').map((part) => part.trim()).filter((part, i, all) => part && !value.includes(part) && all.indexOf(part) === i);
    if (fresh.length) onChange([...value, ...fresh]);
    setText('');
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
  }

  return (
    <div className={className}>
      <Input aria-label={label} value={text} placeholder={placeholder} disabled={disabled} onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setText(e.target.value))} onKeyDown={onKeyDown} onBlur={() => add(text)} />
      {value.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {value.map((tag) => (
            <Chip key={tag} text={tag} disabled={disabled} onRemove={() => onChange(value.filter((other) => other !== tag))} />
          ))}
        </ul>
      )}
    </div>
  );
}

interface RowsProps<T> extends ControlProps {
  value: T[];
  onChange(value: T[]): void;
  blank: T;
  /** "highlight" → "Add highlight" */
  noun: string;
  max?: number;
  children: (row: T, update: (row: T) => void, index: number) => ReactNode;
}

/** Repeating rows with add, remove and move buttons. Base of StringListInput and KeyValueInput; use it for other small tables. */
export function RowsInput<T>({ value, onChange, blank, noun, max = 50, disabled, className, children }: RowsProps<T>) {
  const swap = (a: number, b: number) => onChange(value.map((row, i) => (i === a ? value[b]! : i === b ? value[a]! : row)));
  const root = useRef<HTMLDivElement>(null);
  const added = useRef(false);
  useEffect(() => {
    if (!added.current) return;
    added.current = false;
    root.current?.querySelector<HTMLElement>(':scope > [role=group]:last-of-type :is(input, select, textarea)')?.focus();
  }, [value.length]);
  return (
    <div ref={root} className={cn('space-y-2', className)}>
      {value.map((row, i) => (
        // Rows have no identity of their own; the inputs are controlled, so the position is a safe key.
        <div key={i} role="group" aria-label={`${noun} ${i + 1}`} className="flex items-start gap-1">
          <div className="min-w-0 flex-1">{children(row, (next) => onChange(value.map((other, at) => (at === i ? next : other))), i)}</div>
          {!disabled && (
            <div className="flex shrink-0 pt-1.5">
              <IconButton size="sm" label={`Move ${noun} ${i + 1} up`} icon={<ArrowUp size={16} />} disabled={i === 0} onClick={() => swap(i, i - 1)} className="max-sm:hidden" />
              <IconButton size="sm" label={`Move ${noun} ${i + 1} down`} icon={<ArrowDown size={16} />} disabled={i === value.length - 1} onClick={() => swap(i, i + 1)} className="max-sm:hidden" />
              <IconButton size="sm" variant="danger" label={`Remove ${noun} ${i + 1}`} icon={<Trash2 size={16} />} onClick={() => onChange(value.filter((_, at) => at !== i))} />
            </div>
          )}
        </div>
      ))}
      {!disabled && value.length < max && (
        <Button variant="ghost" size="sm" icon={<Plus size={16} />} onClick={() => {
            added.current = true;
            onChange([...value, blank]);
          }}
        >
          Add {noun}
        </Button>
      )}
    </div>
  );
}

/** Lines of text in a fixed order, e.g. the highlights of a product. */
export const StringListInput = ({ noun = 'line', placeholder, ...props }: TagsInputProps & { noun?: string; max?: number }) => (
  <RowsInput {...props} blank="" noun={noun}>
    {(row, update, i) => <Input id={`${noun}-${i}`} aria-label={`${noun} ${i + 1}`} value={row} placeholder={placeholder} disabled={props.disabled} onChange={(e) => update(e.target.value)} />}
  </RowsInput>
);

interface KeyValueInputProps extends ControlProps {
  value: { label: string; value: string }[];
  onChange(value: { label: string; value: string }[]): void;
  noun?: string;
  /** Suggestions for the left column. */
  suggestions?: readonly string[];
}

/** Label and value rows, e.g. product specifications. */
export const KeyValueInput = ({ noun = 'specification', suggestions, ...props }: KeyValueInputProps) => (
  <>
    <RowsInput {...props} blank={{ label: '', value: '' }} noun={noun}>
      {(row, update, i) => (
        <div className="grid grid-cols-[2fr_3fr] gap-2">
          <Input id={`${noun}-${i}-label`} aria-label={`Name of ${noun} ${i + 1}`} placeholder="Name" value={row.label} disabled={props.disabled} list={suggestions && `${noun}-names`} onChange={(e) => update({ ...row, label: e.target.value })} />
          <Input id={`${noun}-${i}-value`} aria-label={`Value of ${noun} ${i + 1}`} placeholder="Value" value={row.value} disabled={props.disabled} onChange={(e) => update({ ...row, value: e.target.value })} />
        </div>
      )}
    </RowsInput>
    {suggestions && (
      <datalist id={`${noun}-names`}>
        {suggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    )}
  </>
);
