'use client';

import { DoorClosed } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useLook } from '@/lib/admin/look/context';
import { leavePlain } from '@/lib/admin/look/mine';
import { useAdmin } from '@/lib/admin/session';
import { cn } from '@/lib/cn';
import { CommandPalette } from './command-palette';
import { Sidebar } from './sidebar';
import { TopBar } from './top-bar';

const NARROW = '(max-width: 1279px)';
const PHONE = '(max-width: 1023px)';

const watch = (query: string) => (notify: () => void) => {
  const media = matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};
const watchNarrow = watch(NARROW);
const watchPhone = watch(PHONE);

/** Sidebar, top bar and page area. Only rendered in the browser, after the session is known. */
export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const narrow = useSyncExternalStore(watchNarrow, () => matchMedia(NARROW).matches, () => false);
  const phone = useSyncExternalStore(watchPhone, () => matchMedia(PHONE).matches, () => false);
  const { mine, plain, setMine } = useLook();
  const [openHere, setOpenHere] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [searching, setSearching] = useState(false);
  const openSearch = useCallback(() => setSearching(true), []);
  // Small windows start with icons; opening the menu there is for the moment and not a choice for every computer.
  const collapsed = narrow ? !openHere : mine.sidebar_collapsed;

  useEffect(() => setDrawer(false), [pathname]);

  function toggle() {
    if (phone) return setDrawer(true);
    if (narrow) setOpenHere(collapsed);
    else setMine({ sidebar_collapsed: !collapsed });
  }

  return (
    <div className="flex min-h-dvh bg-panel">
      <a href="#content" className="sr-only z-50 rounded-lg bg-surface px-4 py-2 font-semibold text-brand-700 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to the page
      </a>
      {phone ? (
        <SidebarDrawer open={drawer} onClose={() => setDrawer(false)} />
      ) : (
        <aside className={cn('sticky top-0 h-dvh shrink-0 transition-[width] duration-200', collapsed ? 'w-17' : 'w-(--side-width)')}>
          <Sidebar collapsed={collapsed} />
        </aside>
      )}
      <div className="flex min-w-0 flex-1 flex-col has-[>[data-notice-line]]:[--notice-line:--spacing(9)]">
        <TopBar onSearch={openSearch} onToggleMenu={toggle} menuLabel={phone ? 'Open menu' : collapsed ? 'Show menu names' : 'Show icons only'} />
        <MaintenanceLine />
        <main id="content" className="flex-1 px-4 py-5 lg:px-6 lg:py-6">
          {plain && (
            <Alert className="mb-4" title="This window shows the original design" action={<Button size="sm" variant="outline" onClick={leavePlain}>Show the saved look</Button>}>
              Nothing was changed. The saved look can be corrected in Appearance, Admin Designer.
            </Alert>
          )}
          {children}
        </main>
      </div>
      <CommandPalette open={searching} onOpen={openSearch} onClose={() => setSearching(false)} />
    </div>
  );
}

const SITE_CONTROL = '/admin/security/emergency';

/** So that nobody forgets to open the shop again. Pages that fill the window subtract its height, --notice-line. */
function MaintenanceLine() {
  const { isShopClosed, can } = useAdmin();
  const pathname = usePathname();
  if (!isShopClosed) return null;
  return (
    <p data-notice-line role="status" className="flex h-9 shrink-0 items-center justify-center gap-x-3 border-b border-star/30 bg-amber-soft px-4 text-[13px] whitespace-nowrap text-ink-900 print:hidden">
      <span>
        <DoorClosed size={16} aria-hidden className="mr-1.5 inline align-[-3px] text-amber-ink" />
        <strong className="font-semibold">Maintenance mode is on.</strong> <span className="max-sm:hidden">Visitors only see your notice.</span>
      </span>
      {can('staff') && pathname !== SITE_CONTROL && (
        <Link href={SITE_CONTROL} className="font-semibold text-amber-ink underline underline-offset-2">
          Site control
        </Link>
      )}
    </p>
  );
}

function SidebarDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Before the effects of the menu, which measure where its entries stand.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open) dialog?.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-label="Menu" className="overlay open:flex" style={{ '--panel-from': 'translateX(-100%)' } as React.CSSProperties} onClose={onClose} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div data-panel className="h-full w-[min(18rem,86vw)] shadow-pop" onClick={(e) => (e.target as Element).closest('a') && onClose()}>
        <Sidebar onClose={onClose} hidden={!open} />
      </div>
    </dialog>
  );
}
