'use client';

import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

type ToastTone = 'success' | 'error' | 'info';
interface ToastAction {
  label: string;
  onClick: () => void;
}
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
  action?: ToastAction;
}
interface ToastApi {
  success: (message: string, action?: ToastAction) => void;
  error: (message: string, action?: ToastAction) => void;
  info: (message: string, action?: ToastAction) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const context = use(ToastContext);
  if (!context) throw new Error('useToast needs <ToastProvider>');
  return context;
}

const ICONS = {
  success: <CircleCheck size={20} aria-hidden className="shrink-0 text-[#4ade80]" />,
  error: <CircleAlert size={20} aria-hidden className="shrink-0 text-[#fb7185]" />,
  info: <Info size={20} aria-hidden className="shrink-0 text-brand-300" />,
};
const MAX_VISIBLE = 3;
const LIFETIME = { success: 4000, info: 5000, error: 7000 };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const region = useRef<HTMLDivElement>(null);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const api = useMemo<ToastApi>(() => {
    const push = (tone: ToastTone) => (message: string, action?: ToastAction) => {
      const id = nextId.current++;
      setToasts((list) => [...list.filter((t) => t.message !== message), { id, tone, message, action }].slice(-MAX_VISIBLE));
      setTimeout(() => dismiss(id), LIFETIME[tone]);
    };
    return { success: push('success'), error: push('error'), info: push('info') };
  }, [dismiss]);

  // Reopening the popover lifts the toasts above a dialog that opened after them.
  useEffect(() => {
    const el = region.current;
    if (!el) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);

  return (
    <ToastContext value={api}>
      {children}
      {/* Higher on phones where a page has its own bar with the main button: a message must not cover "Pay" or "Checkout". */}
      <div
        ref={region}
        popover="manual"
        role="region"
        aria-label="Notifications"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-auto bottom-[calc(var(--dock)+1.5rem)] m-0 mx-auto w-full max-w-md flex-col gap-2 overflow-visible bg-transparent px-4 open:flex"
      >
        {toasts.map((t) => (
          <div key={t.id} role={t.tone === 'error' ? 'alert' : undefined} className={cn('pointer-events-auto flex animate-fade-up items-center gap-3 rounded-xl border border-white/15 bg-ink-900 py-2 pr-2 pl-4 text-sm text-white shadow-pop')}>
            {ICONS[t.tone]}
            <p className="min-w-0 flex-1 py-1">{t.message}</p>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action?.onClick();
                  dismiss(t.id);
                }}
                className="min-h-8 shrink-0 rounded-lg px-2.5 font-semibold text-sun-400 hover:bg-white/10"
              >
                {t.action.label}
              </button>
            )}
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)} className="flex size-8 shrink-0 items-center justify-center rounded-lg text-white/70 hover:bg-white/10 hover:text-white">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
