'use client';

import { Eye, X } from 'lucide-react';
import { notFound, useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { Button, IconButton } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useEditor } from '@/lib/admin/design/use-editor';
import { cn } from '@/lib/cn';
import type { Editor } from '@/lib/admin/design/editor';
import type { Target } from '@/lib/admin/design/document';
import { Dialogs } from '../design/dialogs';
import { useStudio } from '../design/studio-ui';
import { DesignWorkspace, useDesignKeys } from '../design/workspace';
import { groupAt, GROUPS, isPart, type SettingsGroup } from './cards';
import { AppearanceContext } from './context';
import { Head } from './head';
import { PreviewPane } from './preview-pane';
import { TabDock } from './tab-dock';
import { studioHref } from './studio-href';
import { BASE, findTab, tabHref, TABS, type AppearanceTab, type TabKey } from '@/lib/admin/appearance/tabs';

const WIDE = '(min-width: 1280px)';
const watchWide = (notify: () => void) => {
  const media = matchMedia(WIDE);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};
const useWide = () => useSyncExternalStore(watchWide, () => matchMedia(WIDE).matches, () => true);

/** The same open design, bars and preview around all tabs, so that nothing is loaded again when another tab is opened. */
export function AppearanceFrame({ children }: { children: ReactNode }) {
  const { tab: key } = useParams<{ tab?: string }>();
  const tab = findTab(key ?? TABS[0]?.key);
  /** Leads to a part of the design from windows such as "Publish". */
  const opener = useRef<((target: Target, field: string | null) => void) | null>(null);
  const onShow = useCallback((_: Editor, target: Target, field: string | null) => opener.current?.(target, field), []);
  if (!tab) notFound();
  return (
    // The section fills the page area to its edges.
    <div className="-mx-4 -my-5 lg:-mx-6 lg:-my-6">
      <DesignWorkspace within={`${BASE}/`} onShow={onShow} startDevice={innerWidth < 768 ? 'phone' : 'desktop'} skeleton={<FrameSkeleton />}>
        <Frame tab={tab} opener={opener}>
          {children}
        </Frame>
      </DesignWorkspace>
    </div>
  );
}

const FrameSkeleton = () => (
  <div role="status" aria-label="Loading the design" className="p-4 lg:px-5">
    <Skeleton className="h-10 w-72 rounded-xl" />
    <Skeleton className="mt-4 h-20 rounded-2xl" />
    <div className="mt-5 grid gap-5 xl:grid-cols-[30rem_1fr]">
      <Skeleton className="h-96 rounded-2xl" />
      <Skeleton className="h-96 rounded-2xl max-xl:hidden" />
    </div>
  </div>
);

interface FrameProps {
  tab: AppearanceTab;
  opener: RefObject<((target: Target, field: string | null) => void) | null>;
  children: ReactNode;
}

function Frame({ tab, opener, children }: FrameProps) {
  const editor = useEditor();
  const { autosave } = useStudio();
  const router = useRouter();
  const wide = useWide();
  const [isPreviewOpen, setPreviewOpen] = useState(false);
  const [anchor, setAnchor] = useState<{ id: string } | null>(null);
  /** The part of the next tab is chosen already, together with a field. */
  const isAsked = useRef(false);
  const settings = useRef<HTMLDivElement>(null);
  const onKey = useDesignKeys();

  const openTab = useCallback(
    (key: TabKey, id?: string) => {
      setPreviewOpen(false);
      setAnchor(id ? { id } : null);
      router.push(tabHref(key), { scroll: !id });
    },
    [router],
  );
  const openField = useCallback(
    (part: SettingsGroup['part'], field: string) => {
      const group = groupAt(part, field);
      if (!group) return;
      setPreviewOpen(false);
      setAnchor(null);
      isAsked.current = GROUPS[group].tab !== tab.key;
      editor.select(part, field, false);
      if (isAsked.current) router.push(tabHref(GROUPS[group].tab), { scroll: false });
    },
    [editor, router, tab],
  );

  useEffect(() => {
    opener.current = (target, field) => {
      if (target === 'theme' && !field) openTab('themes');
      else if (isPart(target) && field) openField(target, field);
      else if (target === 'header' || target === 'footer' || target === 'floating') openTab(target);
      else void autosave.save().then(() => router.push(studioHref(editor.state.doc, target)));
    };
  }, [opener, openField, openTab, autosave, editor, router]);

  // A new tab starts at its top, and the preview shows the part it is about.
  useEffect(() => {
    if (isAsked.current) isAsked.current = false;
    else editor.select(tab.part ?? null);
    settings.current?.scrollTo(0, 0);
  }, [tab, editor]);

  useEffect(() => {
    if (!anchor) return;
    const until = Date.now() + 4000;
    const timer = setInterval(() => {
      const element = document.getElementById(anchor.id);
      if (!element && Date.now() < until) return;
      clearInterval(timer);
      showElement(element);
    }, 80);
    return () => clearInterval(timer);
  }, [anchor, tab]);

  // Addresses from other pages: /admin/appearance/header?find=header.logo or …/advanced?find=%23versions
  useEffect(() => {
    const wanted = new URLSearchParams(location.search).get('find');
    if (!wanted) return;
    history.replaceState(null, '', location.pathname);
    if (wanted.startsWith('#')) setAnchor({ id: wanted.slice(1) });
    else openField(wanted.split('.')[0] as SettingsGroup['part'], wanted.split('.').slice(1).join('.'));
    // Only the address the section was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Sections, popups and pages are changed beside the full preview of the design studio. */
  const onPick = useCallback(
    (target: string, field: string | null) => {
      if (isPart(target)) openField(target, field ?? (target === 'floating' ? 'items' : 'background'));
      else editor.select(target, null, false);
    },
    [editor, openField],
  );
  const context = useMemo(() => ({ tab, openField, openTab }), [tab, openField, openTab]);
  const preview = <PreviewPane onKey={onKey} onPick={onPick} />;

  return (
    <AppearanceContext value={context}>
      <div className="flex flex-col xl:h-[calc(100dvh-var(--topbar)-var(--notice-line,0px))]" style={{ '--tone-from': tab.tone[0], '--tone-to': tab.tone[1] } as CSSProperties}>
        <Head />
        <TabDock active={tab.key} />
        <div className={cn('min-h-0 flex-1', tab.preview && 'xl:grid xl:grid-cols-[minmax(26rem,32rem)_minmax(0,1fr)]')}>
          {/* "relative" keeps texts for screen readers, which are placed absolutely, inside the scrolling column. */}
          <div ref={settings} className="relative overscroll-contain p-4 pb-24 lg:px-5 xl:h-full xl:overflow-y-auto xl:pb-10">
            {children}
          </div>
          {wide && (
            <aside aria-label="Live preview" hidden={!tab.preview} className="min-h-0 border-l border-line">
              {preview}
            </aside>
          )}
        </div>
      </div>
      {!wide && tab.preview && (
        <>
          <Button icon={<Eye size={18} />} pill onClick={() => setPreviewOpen(true)} className="fixed right-4 bottom-4 z-20 shadow-pop">
            Preview
          </Button>
          <PreviewWindow open={isPreviewOpen} onClose={() => setPreviewOpen(false)}>
            {preview}
          </PreviewWindow>
        </>
      )}
      <Dialogs />
    </AppearanceContext>
  );
}

/** The preview on small screens. It stays loaded once it was opened. */
function PreviewWindow({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [wasOpened, setOpened] = useState(open);
  if (open && !wasOpened) setOpened(true);
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open) ref.current?.close();
  }, [open]);
  return (
    <dialog ref={ref} data-preview aria-label="Live preview" className="overlay" onClose={onClose}>
      <div data-panel className="flex h-full flex-col bg-surface">
        <div className="flex items-center justify-between border-b border-line py-1.5 pr-2 pl-4">
          <h2 className="text-base">Live preview</h2>
          <IconButton label="Close the preview" icon={<X size={20} />} onClick={onClose} />
        </div>
        <div className="min-h-0 flex-1">{wasOpened && children}</div>
      </div>
    </dialog>
  );
}

function showElement(element: HTMLElement | null): void {
  if (!element) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  element.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  element.focus({ preventScroll: true });
  if (!calm) element.animate([{ boxShadow: '0 0 0 6px rgb(139 92 246 / .3)' }, { boxShadow: '0 0 0 6px rgb(139 92 246 / 0)' }], { duration: 1600, easing: 'ease-out' });
}
