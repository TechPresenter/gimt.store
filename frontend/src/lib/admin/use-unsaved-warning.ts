'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';

export const UNSAVED = {
  title: 'Leave without saving?',
  text: 'Your changes on this page have not been saved.',
  confirmLabel: 'Leave without saving',
  danger: true,
} as const;

/** How many forms on screen have unsaved changes. */
let unsaved = 0;

/** Asks before a link or closing the tab throws away changes. useAdminForm already does this. */
export function useUnsavedWarning(active: boolean): void {
  const router = useRouter();
  const confirm = useConfirm();

  useEffect(() => {
    if (!active) return;
    unsaved++;
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    // Capture phase, so it runs before next/link starts the navigation.
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest('a');
      if (!link || e.button || e.metaKey || e.ctrlKey || e.shiftKey || link.target || link.download || link.origin !== location.origin || link.pathname === location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      void confirm(UNSAVED).then((leave) => leave && router.push(link.pathname + link.search + link.hash));
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      unsaved--;
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [active, confirm, router]);
}

/** router.push for buttons and search results, with the same question as a link. */
export function useLeave(): (href: string) => Promise<void> {
  const router = useRouter();
  const confirm = useConfirm();
  return useCallback(
    async (href) => {
      if (!unsaved || (await confirm(UNSAVED))) router.push(href);
    },
    [confirm, router],
  );
}
