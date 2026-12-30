'use client';

import { FileText, Keyboard, Layers, Megaphone, Palette, Sparkles, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { cn } from '@/lib/cn';
import { ExtrasPanel } from './panels/extras-panel';
import { PagesPanel } from './panels/pages-panel';
import { PopupsPanel } from './panels/popups-panel';
import { SectionsPanel } from './panels/sections-panel';
import { ThemePanel } from './panels/theme-panel';
import { usePanels, useStudio, type Panel } from './studio-ui';

const PANELS: { key: Panel; label: string; Icon: LucideIcon; Content: () => ReactNode; target?: string }[] = [
  { key: 'sections', label: 'Sections', Icon: Layers, Content: SectionsPanel },
  { key: 'theme', label: 'Theme', Icon: Palette, Content: ThemePanel, target: 'theme' },
  { key: 'popups', label: 'Popups', Icon: Megaphone, Content: PopupsPanel },
  { key: 'extras', label: 'Extras', Icon: Sparkles, Content: ExtrasPanel, target: 'floating' },
  { key: 'pages', label: 'Pages', Icon: FileText, Content: PagesPanel },
];
const RAIL_BUTTON = 'flex w-full flex-col items-center gap-1 rounded-xl py-2.5 text-[11.5px] font-medium text-white transition-colors focus-visible:outline-white';

/** Rail with the areas of the design and, beside it, the list of the chosen one. */
export function SidePanel() {
  const editor = useEditor();
  const { open } = useStudio();
  const { panel, setPanel } = usePanels();
  const target = useEditorState((state) => state.target);
  const active = PANELS.find(({ key }) => key === panel) ?? PANELS[0];

  return (
    <div className="flex min-h-0 border-r border-line bg-surface">
      <nav aria-label="Parts of the design" className="flex w-19 shrink-0 flex-col gap-1 bg-[linear-gradient(180deg,#24074c,#1d094a_45%,#1e0d5b)] px-1.5 py-2.5">
        {PANELS.map(({ key, label, Icon, target: part }) => (
          <button
            key={key}
            type="button"
            aria-current={key === panel ? 'true' : undefined}
            onClick={() => {
              setPanel(key);
              if (part) editor.select(part);
              // What was open at the right belongs to another area now.
              else if (target === 'theme' || target === 'floating') editor.select(null);
            }}
            className={cn(RAIL_BUTTON, key === panel ? 'bg-linear-to-r from-active to-active-to shadow-card' : 'hover:bg-white/10')}
          >
            <Icon size={22} strokeWidth={1.8} aria-hidden />
            {label}
          </button>
        ))}
        <button type="button" onClick={() => open({ kind: 'keys' })} className={cn(RAIL_BUTTON, 'mt-auto text-white/80 hover:bg-white/10 hover:text-white')}>
          <Keyboard size={22} strokeWidth={1.8} aria-hidden />
          Help
        </button>
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">{active && <active.Content />}</div>
    </div>
  );
}
