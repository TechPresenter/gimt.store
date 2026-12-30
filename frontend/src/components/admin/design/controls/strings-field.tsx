'use client';

import { Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { IconButton } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { useControls } from './context';
import { Grip } from './item-list';
import { singular } from './words';
import { moved, useSortable } from './sortable';
import { HindiBox, HindiToggle, TextBox } from './text-field';

const MAX_LENGTH = 160;

interface StringsFieldProps {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  help?: string;
  error?: string;
  /** Messages by position. */
  rowErrors: Record<string, string>;
  max?: number;
  placeholder?: string;
  translatable?: boolean;
}

/** Short lines in order. Enter starts the next line, Backspace in an empty one removes it, and a pasted list becomes several lines. */
export function StringsField({ label, value, onChange, help, error, rowErrors, max = Infinity, placeholder, translatable }: StringsFieldProps) {
  const { hi, disabled } = useControls();
  const [inHindi, setInHindi] = useState(false);
  const noun = singular(label);
  const nameOf = (index: number) => value[index] || `${noun} ${index + 1}`;
  const sort = useSortable({ count: value.length, nameOf, onMove: (from, to) => onChange(moved(value, from, to)) });
  const root = useRef<HTMLDivElement>(null);
  const focus = (index: number) => requestAnimationFrame(() => root.current?.querySelectorAll<HTMLElement>('[data-line]')[index]?.querySelector('textarea')?.focus());

  function add(at: number, lines = ['']) {
    if (value.length >= max) return;
    onChange(value.toSpliced(at, 0, ...lines).slice(0, max));
    focus(at + lines.length - 1);
  }
  function remove(at: number) {
    onChange(value.filter((_, i) => i !== at));
    if (at > 0) focus(at - 1);
  }

  return (
    <Field label={label} hint={help} error={error} aside={translatable && value.length > 0 && <HindiToggle label={label} open={inHindi} hasText={value.some((text) => hi[text.trim()])} onClick={() => setInHindi(!inHindi)} />}>
      <div ref={root} className="grid grid-cols-1 gap-1.5">
        {value.length > 0 && (
          <ul ref={sort.list} aria-label={label} className="grid grid-cols-1 gap-1.5">
            {value.map((text, i) => (
              // Lines have no identity; they are controlled, so the position is a safe key.
              <li key={i} data-line style={sort.styleOf(i)} className={cn('min-w-0 rounded-lg bg-surface', sort.isDragged(i) && 'shadow-lift')}>
                <div className="flex items-start">
                  {!disabled && <Grip {...sort.grip(i)} className="-ml-1.5" />}
                  <div className="grid min-w-0 flex-1 grid-cols-1 gap-1">
                    <TextBox
                      label={`${label}, ${i + 1}`}
                      value={text}
                      maxLength={MAX_LENGTH}
                      placeholder={placeholder}
                      disabled={disabled}
                      onChange={(next) => onChange(value.with(i, next))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') add(i + 1);
                        else if (e.key === 'Backspace' && !text) {
                          e.preventDefault();
                          remove(i);
                        }
                      }}
                    />
                    {inHindi && <HindiBox english={text} label={`${label}, ${i + 1}`} />}
                  </div>
                  {!disabled && <IconButton size="sm" label={`Remove ${nameOf(i)}`} icon={<X size={15} />} onClick={() => remove(i)} className="mt-0.5 -mr-1.5" />}
                </div>
                {rowErrors[i] && <p role="alert" className="mt-1 text-[13px] font-medium text-rose">{rowErrors[i]}</p>}
              </li>
            ))}
          </ul>
        )}
        <p role="status" className="sr-only">{sort.status}</p>
        {!disabled && value.length < max && (
          <button type="button" onClick={() => add(value.length)} className="flex h-8 items-center gap-1 justify-self-start rounded-lg px-1.5 text-[13px] font-semibold text-brand-700 hover:bg-brand-50">
            <Plus size={15} aria-hidden /> Add {noun}
          </button>
        )}
        {disabled && !value.length && <p className="text-[13px] text-ink-500">None</p>}
      </div>
    </Field>
  );
}
