'use client';

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/overlay';
import type { AdminForm } from '@/lib/admin/use-admin-form';
import { UNSAVED } from '@/lib/admin/use-unsaved-warning';
import { useConfirm } from './confirm';
import { Form } from './form';

interface SlideOverProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}

const WIDTH = { normal: 'max-w-[34rem]!', wide: 'max-w-[52rem]!' };

/** Panel from the right for details or a short form; the list stays behind it. */
export const SlideOver = ({ wide, ...props }: SlideOverProps) => <Drawer {...props} className={wide ? WIDTH.wide : WIDTH.normal} />;

/**
 * State of a panel for one record of a list.
 *
 * const panel = usePanel<AdminBrand>({ newFromUrl: true });
 * <Button onClick={() => panel.show(null)}>Add brand</Button>
 * <BrandPanel key={panel.key} open={panel.open} onClose={panel.close} brand={panel.item} />
 *
 * With newFromUrl the panel opens by itself for ?new=1, the address used by the dashboard's quick actions.
 */
export function usePanel<T>({ newFromUrl = false }: { newFromUrl?: boolean } = {}) {
  const [state, setState] = useState<{ open: boolean; item: T | null; key: number }>(() => ({ open: newFromUrl && new URLSearchParams(location.search).get('new') === '1', item: null, key: 0 }));

  useEffect(() => {
    const url = new URL(location.href);
    if (!newFromUrl || !url.searchParams.has('new')) return;
    url.searchParams.delete('new');
    history.replaceState(null, '', url);
  }, [newFromUrl]);

  const show = useCallback((item: T | null) => setState(({ key }) => ({ open: true, item, key: key + 1 })), []);
  const close = useCallback(() => setState((current) => ({ ...current, open: false })), []);
  return { ...state, show, close };
}

interface SlideOverFormProps<T extends object> extends Omit<SlideOverProps, 'footer'> {
  form: AdminForm<T>;
  saveLabel?: string;
  /** Left side of the footer, e.g. a delete button. */
  extra?: ReactNode;
}

/**
 * SlideOver around a form from useAdminForm, with Save and Cancel. Asks before closing with changes.
 * Keep the form in its own component and open it with usePanel, so that it starts fresh for every record.
 */
export function SlideOverForm<T extends object>({ form, saveLabel = 'Save', extra, onClose, open, children, ...props }: SlideOverFormProps<T>) {
  const id = useId();
  const confirm = useConfirm();
  const content = useRef<HTMLDivElement>(null);
  const { dirty, saving } = form;

  async function tryClose() {
    // Closing the <dialog> reports back here once more, after `open` has become false.
    if (saving || !open) return;
    if (dirty && !(await confirm({ ...UNSAVED, title: 'Close without saving?', confirmLabel: 'Close without saving' }))) return;
    onClose();
  }

  const latest = useRef(tryClose);
  useEffect(() => {
    latest.current = tryClose;
  });
  // The browser closes a dialog on Escape without asking; with changes on screen the question comes first.
  useEffect(() => {
    if (!open || !(dirty || saving)) return;
    const onKey = (e: KeyboardEvent) => {
      const inside = content.current?.closest('dialog')?.contains(e.target as Node);
      if (e.key !== 'Escape' || e.defaultPrevented || !inside || document.querySelector('[popover=auto]:popover-open')) return;
      e.preventDefault();
      void latest.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, dirty, saving]);

  return (
    <SlideOver
      {...props}
      open={open}
      onClose={() => void tryClose()}
      footer={
        <div className="flex items-center gap-3">
          {extra}
          <Button variant="outline" className="ml-auto" onClick={() => void tryClose()} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form={id} loading={saving}>
            {saveLabel}
          </Button>
        </div>
      }
    >
      <div ref={content}>
        <Form id={id} form={form}>
          <div className="grid gap-4">{children}</div>
        </Form>
      </div>
    </SlideOver>
  );
}
