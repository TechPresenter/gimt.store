'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';

const SHOW_AFTER = 120;

/**
 * Thin bar while the next page loads. It replaces loading.tsx on pages that must answer 404 (see docs/FRONTEND.md).
 * Put data-progress="off" on a link whose click does something other than navigate.
 */
export const RouteProgress = () => (
  <Suspense>
    <Bar />
  </Suspense>
);

function Bar() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const here = `${pathname}?${search}`;
  const [from, setFrom] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const busy = from === here;

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest('a');
      if (!link || e.button || e.metaKey || e.ctrlKey || e.shiftKey || link.target || link.download || link.dataset.progress === 'off') return;
      if (link.origin !== location.origin || /^\/(api|media|feeds)\//.test(link.pathname) || `${link.pathname}${link.search}` === `${location.pathname}${location.search}`) return;
      setFrom(here);
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [here]);

  useEffect(() => {
    if (!busy) return setVisible(false);
    const timer = setTimeout(() => setVisible(true), SHOW_AFTER);
    return () => clearTimeout(timer);
  }, [busy]);

  if (!busy || !visible) return null;
  return (
    <div role="progressbar" aria-label="Loading page" className="fixed inset-x-0 top-0 z-50 h-[3px] overflow-hidden bg-brand-100">
      <div className="h-full w-1/3 animate-[progress_1.1s_ease-in-out_infinite] rounded-full bg-btn" />
    </div>
  );
}
