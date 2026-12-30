'use client';

import { MonitorSmartphone } from 'lucide-react';
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Spinner } from '@/components/ui/spinner';
import { useEditorState } from '@/lib/admin/design/use-editor';
import { cn } from '@/lib/cn';
import type { PreviewPage } from '@/types/design';
import { Canvas } from './canvas';
import { Dialogs } from './dialogs';
import { Inspector } from './inspector';
import { SidePanel } from './side-panel';
import { PanelsContext, useStudio, type Panel } from './studio-ui';
import { TopBar } from './top-bar';
import { DesignWorkspace, useDesignKeys } from './workspace';

const NARROW = '(max-width: 1023px)';
const watchNarrow = (notify: () => void) => {
  const media = matchMedia(NARROW);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};

export function DesignStudio() {
  const narrow = useSyncExternalStore(watchNarrow, () => matchMedia(NARROW).matches, () => false);
  const [view] = useState(viewFromUrl);
  if (narrow) return <TooNarrow />;
  return (
    // Not "hidden": that can still be scrolled by code, which pushed the top bar out of the window.
    <div className="h-dvh overflow-clip">
      <DesignWorkspace
        view={view}
        skeleton={
          <div className="flex h-full items-center justify-center bg-head">
            <Spinner size={34} label="Opening the design studio" />
          </div>
        }
      >
        <Frame />
      </DesignWorkspace>
    </div>
  );
}

const TooNarrow = () => (
  <div className="flex min-h-dvh items-center justify-center bg-surface p-4">
    <div>
      <h1 className="sr-only">Design studio</h1>
      <EmptyState
        icon={<MonitorSmartphone />}
        title="The design studio needs a larger screen"
        text="Open this page on a computer, or turn your tablet sideways: the preview and the settings are next to each other. Colours, fonts, header, footer and floating buttons can be changed on this screen too."
        action={
          <>
            <Button href="/admin/appearance/general">Open Appearance</Button>
            <Button variant="outline" href="/admin/design/preview">
              Look at the draft
            </Button>
          </>
        }
      />
    </div>
  </div>
);

/** Page and part to start with: /admin/design?page=offers&edit=header */
function viewFromUrl() {
  const query = new URLSearchParams(location.search);
  const page = query.get('page');
  return { page: (page === 'offers' || page?.startsWith('page:') ? page : 'home') as PreviewPage, target: query.get('edit') };
}

const PANEL_OF: Record<string, Panel> = { theme: 'theme', floating: 'extras', popup: 'popups', section: 'sections', header: 'sections', footer: 'sections', offers: 'sections' };

function Frame() {
  const { viewing } = useStudio();
  const target = useEditorState((state) => state.target);
  const [panel, setPanel] = useState<Panel>('sections');
  const [isWide, setWide] = useState(false);

  // The list at the left follows what is selected.
  const [shownTarget, setShownTarget] = useState<string | null>(null);
  if (target !== shownTarget) {
    setShownTarget(target);
    setPanel(PANEL_OF[target?.split(':')[0] ?? ''] ?? panel);
  }

  const panels = useMemo(() => ({ panel, setPanel, isWide, setWide }), [panel, isWide]);
  const onKey = useDesignKeys(
    useCallback((event: KeyboardEvent) => {
      const isToggle = (event.ctrlKey || event.metaKey) && event.key === '\\';
      if (isToggle) setWide((on) => !on);
      return isToggle;
    }, []),
  );

  const hasSides = !isWide && !viewing;
  return (
    <PanelsContext value={panels}>
      <div className="grid h-full grid-rows-[3.75rem_minmax(0,1fr)]">
        <TopBar />
        <div className={cn('grid min-h-0', hasSides ? 'grid-cols-[21.5rem_minmax(0,1fr)_22rem] xl:grid-cols-[22rem_minmax(0,1fr)_23rem]' : 'grid-cols-[minmax(0,1fr)]')}>
          {hasSides && <SidePanel />}
          <Canvas onKey={onKey} />
          {hasSides && <Inspector />}
        </div>
      </div>
      <Dialogs />
    </PanelsContext>
  );
}
