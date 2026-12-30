'use client';

import { ArrowRight, MousePointerClick } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { targetName } from '@/lib/admin/design/fields';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { DeviceSwitch, PageMenu, TryButton } from '../design/bar';
import { Canvas } from '../design/canvas';
import { studioHref } from './studio-href';

interface PreviewPaneProps {
  onKey: (event: KeyboardEvent) => void;
  /** A click on a part of the page, and the text in it. */
  onPick: (target: string, field: string | null) => void;
}

/** The shop as it looks with the draft. A click on the header, the footer or a floating button opens its settings. */
export function PreviewPane({ onKey, onPick }: PreviewPaneProps) {
  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-line bg-surface px-3 py-1.5">
        <PageMenu className="max-w-44" />
        <DeviceSwitch />
        <TryButton />
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col *:first:min-h-0 *:first:flex-1">
        <Canvas onKey={onKey} onPick={onPick} />
        <Picked />
      </div>
    </div>
  );
}

/** The chosen section, popup or page, with the way to its settings. */
function Picked() {
  const editor = useEditor();
  const doc = useEditorState((state) => state.doc);
  const target = useEditorState((state) => state.target);
  if (!target || !(target.includes(':') || target === 'offers')) return null;
  return (
    <div className="absolute inset-x-3 bottom-3 mx-auto flex max-w-lg items-center gap-3 rounded-2xl bg-ink-950 py-2 pr-2 pl-4 text-sm text-surface shadow-pop">
      <MousePointerClick size={18} aria-hidden className="shrink-0 text-sun-400" />
      <p className="min-w-0 flex-1 truncate">{targetName(editor.schema, doc, target)}</p>
      <Button size="sm" variant="yellow" href={studioHref(doc, target)} iconRight={<ArrowRight size={16} />}>
        Edit it
      </Button>
    </div>
  );
}
