'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

const GAP = 8;
const EDGE = 8;

export type Placement = 'bottom-start' | 'bottom-end' | 'right';

/** Puts a top-layer panel next to its anchor, inside the part of the window that the keyboard of a phone leaves free. */
export function placePanel(panel: HTMLElement, anchor: HTMLElement, placement: Placement = 'bottom-start'): void {
  const rect = anchor.getBoundingClientRect();
  const { offsetWidth: w, offsetHeight: h } = panel;
  const start = visualViewport?.offsetTop ?? 0;
  const end = start + (visualViewport?.height ?? innerHeight);
  const below = rect.bottom + GAP;
  const top = placement === 'right' ? rect.top : below + h > end - EDGE && rect.top - GAP - h > start + EDGE ? rect.top - GAP - h : below;
  const left = placement === 'right' ? rect.right + GAP : placement === 'bottom-end' ? rect.right - w : rect.left;
  panel.style.left = `${Math.max(EDGE, Math.min(left, document.documentElement.clientWidth - w - EDGE))}px`;
  panel.style.top = `${Math.max(start + EDGE, Math.min(top, end - h - EDGE))}px`;
}

interface PopoverProps {
  trigger: ReactNode;
  triggerClass?: string;
  /** Accessible name of the button (when it has no text) and of the panel. */
  label: string;
  /** The trigger shows no text of its own. */
  iconOnly?: boolean;
  /** false = no native tooltip, when the page shows the name in its own way. */
  tip?: boolean;
  placement?: Placement;
  disabled?: boolean;
  panelClass?: string;
  onOpenChange?: (open: boolean) => void;
  /** Rendered only while open. */
  children: (close: () => void) => ReactNode;
}

/** Button with a floating panel for more than a plain menu; use Dropdown for menus. Closes on Escape, on outside clicks and when the focus moves on. */
export function Popover({ trigger, triggerClass, label, iconOnly, tip = true, placement = 'bottom-start', disabled, panelClass, onOpenChange, children }: PopoverProps) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const place = useCallback(() => {
    if (panel.current && button.current) placePanel(panel.current, button.current, placement);
  }, [placement]);

  // Opened by the browser itself before the scripts were there.
  useEffect(() => {
    if ('popover' in HTMLElement.prototype && panel.current?.matches(':popover-open')) setOpen(true);
  }, []);

  useEffect(() => {
    if (!open || !panel.current) return;
    place();
    // Tab leads out of the panel: it would cover the fields that follow.
    const leave = ({ target }: FocusEvent) => {
      if (target instanceof Node && !panel.current?.contains(target) && !button.current?.contains(target)) panel.current?.hidePopover();
    };
    document.addEventListener('focusin', leave);
    const resize = new ResizeObserver(place);
    resize.observe(panel.current);
    // Also when the window around the button scrolls, such as a dialog.
    window.addEventListener('scroll', place, { passive: true, capture: true });
    window.addEventListener('resize', place);
    visualViewport?.addEventListener('resize', place);
    return () => {
      resize.disconnect();
      document.removeEventListener('focusin', leave);
      window.removeEventListener('scroll', place, { capture: true });
      window.removeEventListener('resize', place);
      visualViewport?.removeEventListener('resize', place);
    };
  }, [open, place]);

  const close = useCallback(() => {
    panel.current?.hidePopover();
    button.current?.focus();
  }, []);

  return (
    <>
      <button ref={button} type="button" disabled={disabled} popoverTarget={id} aria-haspopup="dialog" aria-expanded={open} aria-label={iconOnly ? label : undefined} title={iconOnly && tip ? label : undefined} className={triggerClass}>
        {trigger}
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label={label}
        onToggle={(e) => {
          if (e.target !== e.currentTarget) return;
          setOpen(e.newState === 'open');
          onOpenChange?.(e.newState === 'open');
        }}
        className={cn('fixed m-0 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-surface p-0 text-ink-600 shadow-pop open:animate-fade-up', panelClass)}
      >
        {open && children(close)}
      </div>
    </>
  );
}
