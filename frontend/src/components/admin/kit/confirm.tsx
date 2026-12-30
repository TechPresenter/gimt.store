'use client';

import { createContext, use, useCallback, useRef, useState, type ReactNode } from 'react';
import { useToast } from '@/components/providers/toast';
import { ConfirmDialog } from '@/components/ui/overlay';
import { errorMessage } from '@/lib/api-client';

interface ConfirmOptions {
  title: string;
  text?: ReactNode;
  /** Name the action: "Delete banner". */
  confirmLabel: string;
  danger?: boolean;
  /** Work to do after the click. The dialog waits for it; a failure becomes an error toast. */
  run?: () => Promise<unknown>;
}
type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

/** if (await confirm({ title: 'Delete this banner?', confirmLabel: 'Delete banner', danger: true, run: () => adminApi.del(path) })) list.reload(); */
export function useConfirm(): Confirm {
  const context = use(ConfirmContext);
  if (!context) throw new Error('useConfirm needs <ConfirmProvider>');
  return context;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const answer = useRef<((yes: boolean) => void) | null>(null);

  const confirm = useCallback<Confirm>((next) => {
    answer.current?.(false);
    setOptions(next);
    setOpen(true);
    return new Promise((resolve) => {
      answer.current = resolve;
    });
  }, []);

  function finish(yes: boolean) {
    setOpen(false);
    answer.current?.(yes);
    answer.current = null;
  }

  async function onConfirm() {
    if (!options?.run) return finish(true);
    setPending(true);
    try {
      await options.run();
      finish(true);
    } catch (error) {
      toast.error(errorMessage(error));
      finish(false);
    } finally {
      setPending(false);
    }
  }

  return (
    <ConfirmContext value={confirm}>
      {children}
      <ConfirmDialog open={open} onClose={() => !pending && finish(false)} onConfirm={onConfirm} title={options?.title ?? ''} confirmLabel={options?.confirmLabel ?? ''} danger={options?.danger} pending={pending}>
        {options?.text}
      </ConfirmDialog>
    </ConfirmContext>
  );
}
