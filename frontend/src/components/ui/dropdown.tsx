'use client';

import { Check } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { SmartLink } from './smart-link';

export interface MenuItem {
  key?: string;
  label: ReactNode;
  icon?: ReactNode;
  href?: string;
  onSelect?: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Set on every item of a single-choice menu to show a tick on the chosen one. */
  checked?: boolean;
}

interface DropdownProps {
  /** Content of the trigger button. */
  trigger: ReactNode;
  /** Accessible name when the trigger has no text. */
  label?: string;
  triggerClass?: string;
  /** null draws a divider. */
  items: (MenuItem | null)[];
  /** Static content above the items, e.g. the signed-in name. */
  header?: ReactNode;
  align?: 'start' | 'end';
  menuClass?: string;
}

const GAP = 6;
const EDGE = 8;

/** Button with a menu. Lives in the top layer, so scrolling tables and cards never clip it. */
export function Dropdown({ trigger, label, triggerClass, items, header, align = 'start', menuClass }: DropdownProps) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const options = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role^=menuitem]:not([aria-disabled=true])') ?? [])];

  useEffect(() => {
    if (!open) return;
    const close = () => menu.current?.hidePopover();
    window.addEventListener('scroll', close, { passive: true });
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  function show(focus: 'first' | 'last' | null) {
    const panel = menu.current;
    const rect = button.current?.getBoundingClientRect();
    if (!panel || !rect) return;
    panel.showPopover();
    const { offsetWidth: w, offsetHeight: h } = panel;
    const left = align === 'end' ? rect.right - w : rect.left;
    const below = rect.bottom + GAP;
    const top = below + h > innerHeight - EDGE && rect.top - GAP - h > EDGE ? rect.top - GAP - h : below;
    panel.style.left = `${Math.max(EDGE, Math.min(left, document.documentElement.clientWidth - w - EDGE))}px`;
    panel.style.top = `${top}px`;
    if (focus) options().at(focus === 'first' ? 0 : -1)?.focus();
  }

  function close(returnFocus = true) {
    menu.current?.hidePopover();
    if (returnFocus) button.current?.focus();
  }

  function onMenuKey(e: KeyboardEvent) {
    const list = options();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const go = (index: number) => {
      e.preventDefault();
      list.at(index % list.length)?.focus();
    };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(-1);
    else if (e.key === 'Tab') close(false);
  }

  const itemClass = (item: MenuItem) =>
    cn(
      'flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium outline-none transition-colors',
      item.danger ? 'text-rose hover:bg-rose-soft focus:bg-rose-soft' : 'text-ink-900 hover:bg-brand-50 hover:text-brand-700 focus:bg-brand-50 focus:text-brand-700',
      item.disabled && 'pointer-events-none opacity-50',
    );

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        className={triggerClass}
        // The popover closes itself on pointer down; without this the click would reopen it.
        onPointerDown={() => open && button.current?.setAttribute('data-was-open', '')}
        onClick={() => {
          const wasOpen = button.current?.hasAttribute('data-was-open');
          button.current?.removeAttribute('data-was-open');
          if (wasOpen || open) close();
          else show(null);
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          e.preventDefault();
          show(e.key === 'ArrowDown' ? 'first' : 'last');
        }}
      >
        {trigger}
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        onToggle={(e) => setOpen(e.newState === 'open')}
        onKeyDown={onMenuKey}
        className={cn('fixed m-0 max-h-[min(75vh,30rem)] min-w-48 overflow-y-auto rounded-xl border border-line bg-surface p-1.5 text-ink-600 shadow-pop open:animate-fade-up', menuClass)}
      >
        {header && <div className="border-b border-line px-3 pt-1.5 pb-2.5 text-sm">{header}</div>}
        {items.map((item, i) => {
          if (!item) return <hr key={`divider-${i}`} className="my-1.5 border-line" />;
          const role = item.checked === undefined ? 'menuitem' : 'menuitemradio';
          const content = (
            <>
              {item.icon && <span className="shrink-0 text-ink-500">{item.icon}</span>}
              <span className="flex-1">{item.label}</span>
              {item.checked && <Check size={16} aria-hidden className="text-brand-600" />}
            </>
          );
          const shared = { role, tabIndex: -1, 'aria-disabled': item.disabled, 'aria-checked': item.checked, className: itemClass(item) };
          const select = () => {
            close(!item.href);
            item.onSelect?.();
          };
          const key = item.key ?? i;
          return item.href ? (
            <SmartLink key={key} href={item.href} {...shared} onClick={select}>
              {content}
            </SmartLink>
          ) : (
            <button key={key} type="button" {...shared} onClick={select}>
              {content}
            </button>
          );
        })}
      </div>
    </>
  );
}
