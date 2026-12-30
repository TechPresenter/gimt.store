'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { useFieldProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { placePanel } from '@/components/ui/popover';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/cn';

export interface ComboItem {
  key: string;
  content: ReactNode;
  /** Heading shown above the first item of a group. */
  group?: string;
  /** Already chosen: shown but not selectable. */
  disabled?: boolean;
}

interface ComboboxProps {
  query: string;
  onQuery: (query: string) => void;
  items: ComboItem[];
  onPick: (key: string) => void;
  loading?: boolean;
  /** Shown when nothing matches. */
  empty?: ReactNode;
  /** Opens the list on focus, before anything is typed. */
  openOnFocus?: boolean;
  /** Highlights the first match so that Enter takes it. */
  autoHighlight?: boolean;
  placeholder?: string;
  label?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  disabled?: boolean;
  id?: string;
  inputClass?: string;
  panelClass?: string;
  /** Height of the list. */
  listClass?: string;
  inputRef?: Ref<HTMLInputElement>;
  onOpenChange?: (open: boolean) => void;
}

/** Text box with a list of matches in the top layer. Arrow keys move, Enter picks, Escape closes. */
export function Combobox({ query, onQuery, items, onPick, loading, empty, openOnFocus = true, autoHighlight = true, placeholder, label, leading, trailing, disabled, id, inputClass, panelClass, listClass = 'max-h-72', inputRef, onOpenChange }: ComboboxProps) {
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const field = useFieldProps({ id });

  const enabled = items.filter((item) => !item.disabled);
  const current = enabled.find((item) => item.key === active) ?? (autoHighlight ? enabled[0] : undefined);
  const shown = open && (items.length > 0 || !!loading || (!!empty && query.trim() !== ''));

  useEffect(() => {
    const el = panel.current;
    if (!el || !box.current) return;
    if (!shown) {
      if (el.matches(':popover-open')) el.hidePopover();
      return;
    }
    if (!el.matches(':popover-open')) el.showPopover();
    const place = () => {
      if (!box.current) return;
      el.style.minWidth = `${box.current.offsetWidth}px`;
      placePanel(el, box.current);
    };
    place();
    window.addEventListener('scroll', place, { passive: true, capture: true });
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, { capture: true });
      window.removeEventListener('resize', place);
    };
  }, [shown, items.length]);

  function toggle(next: boolean) {
    setOpen(next);
    if (!next) setActive(null);
    if (next !== open) onOpenChange?.(next);
  }

  function pick(item: ComboItem | undefined) {
    if (!item || item.disabled) return;
    toggle(false);
    onPick(item.key);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return toggle(true);
      const at = current ? enabled.indexOf(current) : -1;
      const next = enabled.at(e.key === 'ArrowDown' ? (at + 1) % enabled.length : at < 0 ? -1 : at - 1);
      if (!next) return;
      setActive(next.key);
      document.getElementById(`${listId}-${next.key}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' && shown && current) {
      e.preventDefault();
      pick(current);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      e.stopPropagation();
      toggle(false);
    }
  }

  return (
    <div
      ref={box}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && toggle(false)}
      // The text box keeps the focus while someone clicks in the list or on the arrow.
      onMouseDown={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest('input, button')) return;
        e.preventDefault();
        if (!panel.current?.contains(target)) e.currentTarget.querySelector('input')?.focus();
      }}
    >
      <Input
        {...field}
        ref={inputRef}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-label={label}
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown && current ? `${listId}-${current.key}` : undefined}
        value={query}
        placeholder={placeholder}
        disabled={disabled}
        leading={leading}
        trailing={trailing}
        className={inputClass}
        onFocus={() => openOnFocus && toggle(true)}
        onClick={() => toggle(true)}
        onChange={(e) => {
          onQuery(e.target.value);
          setActive(null);
          toggle(true);
        }}
        onKeyDown={onKeyDown}
      />
      <div ref={panel} popover="manual" className={cn('fixed m-0 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-surface p-1.5 text-ink-600 shadow-pop', panelClass)}>
        <ul id={listId} role="listbox" aria-label={label ?? placeholder ?? 'Matches'} className={cn('overflow-y-auto overscroll-contain', listClass)}>
          {items.map((item, i) => (
            <li key={item.key} role="presentation">
              {item.group && item.group !== items[i - 1]?.group && <p className={cn('px-2.5 pb-1 text-xs font-semibold text-ink-500', i ? 'pt-2.5' : 'pt-1')}>{item.group}</p>}
              <div
                id={`${listId}-${item.key}`}
                role="option"
                aria-selected={item === current}
                aria-disabled={item.disabled || undefined}
                onClick={() => pick(item)}
                onMouseMove={() => !item.disabled && setActive(item.key)}
                className={cn('min-h-9 rounded-lg px-2.5 py-2 text-sm text-ink-900', item.disabled ? 'opacity-45' : 'cursor-pointer', item === current && 'bg-brand-50 text-brand-700')}
              >
                {item.content}
              </div>
            </li>
          ))}
        </ul>
        {!items.length && (
          <div role="status" className="flex items-center justify-center gap-2 px-3 py-4 text-center text-sm text-ink-500">
            {loading ? (
              <>
                <Spinner /> Searching…
              </>
            ) : (
              empty
            )}
          </div>
        )}
      </div>
    </div>
  );
}
