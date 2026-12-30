'use client';

import { Braces } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { Dropdown } from '@/components/ui/dropdown';
import { Field, useFieldProps } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import type { DesignToken } from '@/types/design';
import { useControls } from './context';
import { BOX } from './parts';

const TOKENS: [token: DesignToken, name: string][] = [
  ['store_name', 'Name of the shop'], ['support_phone', 'Phone number'], ['support_email', 'E-mail address'], ['support_hours', 'Opening hours'],
  ['free_shipping_above', 'Free delivery from'], ['year', 'Present year'], ['legal_line', 'Company line'],
];

interface TextBoxProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  multiline?: boolean;
  maxLength?: number;
  placeholder?: string;
  lang?: string;
  disabled?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  inputRef?: Ref<HTMLTextAreaElement>;
  className?: string;
}

/** Text area that grows with its text; a one-line text wraps instead of running out of the narrow panel. */
export function TextBox({ value, onChange, label, multiline, inputRef, onKeyDown, className, ...props }: TextBoxProps) {
  const own = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = own.current;
    if (!el) return;
    el.style.height = 'auto';
    if (el.scrollHeight) el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return (
    <textarea
      {...props}
      {...useFieldProps({})}
      ref={(el) => {
        own.current = el;
        if (typeof inputRef === 'function') inputRef(el);
        else if (inputRef) inputRef.current = el;
      }}
      rows={multiline ? 3 : 1}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(multiline ? e.target.value : e.target.value.replace(/\s*\n\s*/g, ' '))}
      onKeyDown={(e) => {
        onKeyDown?.(e);
        if (!multiline && e.key === 'Enter') e.preventDefault();
      }}
      className={cn(BOX, 'block max-h-72 w-full resize-none overflow-y-auto px-2.5 py-2 leading-snug [field-sizing:fixed]', className)}
    />
  );
}

/** Hindi for one English text of the document. */
export function HindiBox({ english, multiline, label }: { english: string; multiline?: boolean; label: string }) {
  const { hi, setHi, disabled } = useControls();
  const key = english.trim();
  return (
    <TextBox
      lang="hi"
      label={`${label} in Hindi`}
      multiline={multiline}
      value={hi[key] ?? ''}
      onChange={(hindi) => setHi(key, hindi || null)}
      placeholder={key ? 'हिन्दी में लिखें' : 'Write the English text first'}
      disabled={disabled || !key}
      maxLength={2000}
      className="border-brand-200! bg-brand-50/40"
    />
  );
}

/** Button that opens the Hindi text; filled while there is one. */
export const HindiToggle = ({ open, hasText, onClick, onPointerDown, label }: { open: boolean; hasText: boolean; onClick: () => void; onPointerDown?: () => void; label: string }) => (
  <button
    type="button"
    lang="hi"
    aria-expanded={open}
    aria-label={`${label}: Hindi text${hasText ? ', translated' : ''}`}
    title={hasText ? 'Hindi text: translated by you' : 'Add a Hindi text'}
    onPointerDown={onPointerDown}
    onClick={onClick}
    className={cn('flex h-6 items-center rounded-md px-1.5 text-xs font-semibold transition-colors', open ? 'bg-brand-600 text-on-brand' : hasText ? 'bg-brand-100 text-brand-800 hover:bg-brand-200' : 'text-ink-500 hover:bg-brand-50 hover:text-brand-700')}
  >
    हिन्दी
  </button>
);

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: string;
  error?: string;
  /** Not an error, but probably not meant like this. */
  warning?: string | null;
  required?: boolean;
  max?: number;
  multiline?: boolean;
  placeholder?: string;
  /** The text is shown to visitors, so it can have a Hindi version. */
  translatable?: boolean;
  /** Offers the words in braces that stand for values from Settings. */
  tokens?: boolean;
  aside?: ReactNode;
}

export function TextField({ label, value, onChange, help, error, warning, required, max, multiline, placeholder, translatable, tokens, aside }: TextFieldProps) {
  const { hi, setHi, disabled } = useControls();
  const [open, setOpen] = useState(false);
  const [isOutdated, setOutdated] = useState(false);
  /** Leaving the text field may open the Hindi just before the click on its button arrives; the click must not close it again. */
  const wasOpen = useRef<boolean | null>(null);
  const before = useRef({ english: value.trim(), hindi: hi[value.trim()] });
  const box = useRef<HTMLTextAreaElement>(null);
  const english = value.trim();
  const isLong = max !== undefined && value.length > max * 0.75;

  /** Translations belong to the exact English text, so a changed text takes its Hindi along, with a hint to check it. */
  function onBlur() {
    const { english: old, hindi } = before.current;
    before.current = { english, hindi: hi[english] };
    if (!translatable || !english || old === english || !hindi || hi[english]) return;
    setHi(english, hindi);
    setOutdated(true);
    setOpen(true);
  }

  function toggleHindi() {
    setOpen(!(wasOpen.current ?? open));
    wasOpen.current = null;
  }

  function insert(token: DesignToken) {
    const at = box.current?.selectionStart ?? value.length;
    const end = box.current?.selectionEnd ?? at;
    const next = `${value.slice(0, at)}{${token}}${value.slice(end)}`;
    if (max && next.length > max) return;
    onChange(next);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(at + token.length + 2, at + token.length + 2);
    });
  }

  return (
    <div className="min-w-0">
      <Field
        label={label}
        hint={help}
        error={error}
        required={required}
        aside={
          <span className="flex h-6 items-center gap-1 self-center">
            {isLong && <span className={cn('text-xs tabular-nums', value.length > max ? 'font-semibold text-rose' : 'text-ink-500')}>{value.length} / {max}</span>}
            {aside}
            {tokens && !disabled && (
              <Dropdown align="end" label={`${label}: insert a value from Settings`} trigger={<Braces size={14} />} triggerClass="flex size-6 items-center justify-center rounded-md text-ink-500 hover:bg-brand-50 hover:text-brand-700" header={<span className="text-[13px] text-ink-500">Insert a value from Settings</span>} items={TOKENS.map(([token, name]) => ({ key: token, label: name, onSelect: () => insert(token) }))} />
            )}
            {translatable && (!disabled || !!hi[english]) && <HindiToggle label={label} open={open} hasText={!!hi[english]} onPointerDown={() => (wasOpen.current = open)} onClick={toggleHindi} />}
          </span>
        }
      >
        <TextBox inputRef={box} value={value} onChange={onChange} multiline={multiline} maxLength={max} placeholder={placeholder} disabled={disabled} onFocus={() => (before.current = { english, hindi: hi[english] })} onBlur={onBlur} />
      </Field>
      {warning && !error && <p className="mt-1 text-xs text-amber-ink">{warning}</p>}
      {translatable && open && (
        <div className="mt-1.5">
          <HindiBox english={value} multiline={multiline} label={label} />
          <p className={cn('mt-1 text-xs', isOutdated ? 'text-amber-ink' : 'text-ink-500')}>
            {isOutdated ? 'You changed the English text. Does the Hindi still say the same?' : hi[english] ? 'Shown to visitors who read the shop in Hindi.' : 'Empty: the built-in translation if there is one, otherwise English.'}
          </p>
        </div>
      )}
    </div>
  );
}
