'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button, IconButton } from './button';

const EXIT_MS = 250;

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** Stays visible while the body scrolls. */
  footer?: ReactNode;
  /** false = no backdrop click or Escape, for steps that must be answered. */
  dismissible?: boolean;
  children: ReactNode;
}

/**
 * Native <dialog>: the browser traps focus, makes the page inert, handles Escape and returns focus on close.
 * Put data-autofocus on the element that should get focus first.
 */
function Overlay({
  open,
  onClose,
  title,
  description,
  footer,
  dismissible = true,
  children,
  hideTitle,
  align,
  panelClass,
  from,
}: OverlayProps & { hideTitle?: boolean; align: string; panelClass: string; from: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  // The content stays mounted for the exit animation, then unmounts so forms start fresh next time.
  const [present, setPresent] = useState(open);
  if (open && !present) setPresent(true);

  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (open) return;
    dialog?.close();
    const timer = setTimeout(() => setPresent(false), EXIT_MS);
    return () => clearTimeout(timer);
  }, [open]);

  if (!present) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-text` : undefined}
      onClose={onClose}
      onCancel={(e) => !dismissible && e.preventDefault()}
      // A click beside the dialog first closes a list that is open in it.
      onMouseDown={(e) => dismissible && e.target === e.currentTarget && !e.currentTarget.querySelector('[aria-haspopup][aria-expanded="true"]') && onClose()}
      className={cn('overlay', align)}
      style={{ '--panel-from': from } as CSSProperties}
    >
      <div data-panel className={cn('flex flex-col bg-surface shadow-pop', panelClass)}>
        <header className={cn('flex items-start gap-4 border-b border-line px-5 py-4', hideTitle && 'sr-only')}>
          <div className="min-w-0 flex-1">
            <h2 id={`${id}-title`} className="text-lg leading-snug">
              {title}
            </h2>
            {description && (
              <p id={`${id}-text`} className="mt-1 text-sm text-ink-500">
                {description}
              </p>
            )}
          </div>
          {dismissible && <IconButton label="Close" icon={<X size={20} />} onClick={onClose} className="-my-1 -mr-2" />}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>
        {footer && <footer className="border-t border-line px-5 py-4">{footer}</footer>}
      </div>
    </dialog>
  );
}

const MODAL_SIZES = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' } as const;

export function Modal({ size = 'md', ...props }: OverlayProps & { size?: keyof typeof MODAL_SIZES }) {
  return (
    <Overlay
      {...props}
      align="open:flex items-end justify-center sm:items-center sm:p-4"
      panelClass={cn('max-h-[92dvh] w-full rounded-t-2xl sm:rounded-2xl', MODAL_SIZES[size])}
      from="translateY(16px)"
    />
  );
}

const SIDES = {
  right: { align: 'open:flex justify-end', panel: 'h-full w-full max-w-[420px]', from: 'translateX(100%)' },
  left: { align: 'open:flex justify-start', panel: 'h-full w-[88vw] max-w-[360px]', from: 'translateX(-100%)' },
  bottom: { align: 'open:flex items-end', panel: 'max-h-[85dvh] w-full rounded-t-2xl', from: 'translateY(100%)' },
} as const;

export function Drawer({ side = 'right', className, ...props }: OverlayProps & { side?: keyof typeof SIDES; className?: string }) {
  const { align, panel, from } = SIDES[side];
  return <Overlay {...props} align={align} panelClass={cn(panel, className)} from={from} />;
}

interface ConfirmProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  /** Red button, for deleting and cancelling. */
  danger?: boolean;
  pending?: boolean;
}

/** Asks before something that is hard to undo. Name the action in confirmLabel, e.g. "Cancel order". */
export function ConfirmDialog({ open, onClose, onConfirm, title, children, confirmLabel, danger, pending }: ConfirmProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Go back
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={pending}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      {children}
    </Modal>
  );
}
