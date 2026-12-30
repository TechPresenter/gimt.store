'use client';

import { History, MousePointerClick, RefreshCw, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useToast } from '@/components/providers/toast';
import { pageOf, sectionsOf, targetId } from '@/lib/admin/design/document';
import { fieldName } from '@/lib/admin/design/fields';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { usePreview } from '@/lib/admin/design/use-preview';
import { useSectionData } from '@/lib/admin/design/use-section-data';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';
import type { FromPreview } from '@/types/design';
import { useStudio, type Device } from './studio-ui';
import { useRemove } from './use-remove';

/** Size of the pretended window and of the frame around it. A computer is as high as there is room. */
const DEVICES: Record<Device, { width: number; height: number; border: number }> = {
  desktop: { width: 1320, height: Infinity, border: 0 },
  tablet: { width: 820, height: 1180, border: 6 },
  phone: { width: 390, height: 844, border: 6 },
};
const PREVIEW_URL = '/studio-preview';

interface CanvasProps {
  onKey: (event: KeyboardEvent) => void;
  /** A click on a part of the page and a text in it; without it the part is selected. */
  onPick?: (target: string, field: string | null) => void;
}

export function Canvas({ onKey, onPick }: CanvasProps) {
  const editor = useEditor();
  const toast = useToast();
  const { device, interactive, viewing, view, open, player } = useStudio();
  const draft = useEditorState((state) => state.doc);
  const current = useEditorState((state) => state.page);
  const target = useEditorState((state) => state.target);
  const outline = useEditorState((state) => state.outline);
  const doc = viewing?.doc ?? draft;
  // An earlier version may not have the page yet.
  const page = current.startsWith('page:') && !pageOf(doc, current) ? 'home' : current;
  const sections = useMemo(() => sectionsOf(doc, page), [doc, page]);
  const { data, error, reload: reloadData } = useSectionData(sections);

  const remove = useRemove();
  const onMessage = useCallback(
    (message: FromPreview) => {
      if (message.type === 'design:select') {
        if (onPick) onPick(message.target, message.field);
        else editor.select(message.target, message.field, false);
      } else if (!editor.canEdit) {
        toast.info('Your role can look at the design but not change it.');
      } else if (message.type === 'design:text') {
        editor.change(message.target, message.field, message.value, fieldName(editor, message.target, message.field));
      } else if (message.type === 'design:place') {
        const { items } = editor.state.doc.floating;
        const at = items.findIndex(({ id }) => id === message.id);
        if (at >= 0) editor.change('floating', `items.${at}.place.${message.device}`, message.place, `${items[at]?.name}: another place`);
      } else if (message.type === 'design:action') {
        const id = targetId(message.target);
        if (message.action === 'up' || message.action === 'down') editor.moveSection(id, message.action);
        else if (message.action === 'duplicate') editor.copySection(id);
        else if (message.action === 'hide') editor.toggleSection(id);
        else if (message.action === 'insert-after') open({ kind: 'library', index: sectionsOf(editor.state.doc, editor.state.page).findIndex((section) => section.id === id) + 1 });
        else remove(message.target);
      }
    },
    [editor, open, remove, toast, onPick],
  );

  const popup = target?.startsWith('popup:') && !viewing ? targetId(target) : null;
  const preview = usePreview({ doc, page, data, selected: outline, popup, interactive: interactive || !!viewing, onMessage, onKey });

  const { send } = preview;
  useEffect(() => {
    // The changed document is on its way to the frame already; the animation comes after it.
    player.current = (part) => void setTimeout(() => send({ type: 'design:replay', target: part }), 120);
    return () => {
      player.current = null;
    };
  }, [player, send]);

  const [room, setRoom] = useState({ width: 0, height: 0 });
  const measure = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => entry && setRoom({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const size = DEVICES[device];
  const space = { width: room.width - 2 * size.border, height: room.height - 2 * size.border };
  const width = device === 'desktop' ? Math.max(size.width, space.width) : size.width;
  const scale = Math.max(0, Math.min(1, space.width / width, device === 'phone' ? Math.max(0.6, space.height / size.height) : 1));
  const height = Math.min(size.height, space.height / (scale || 1));

  // Another width moves everything: the selected part comes back into view.
  useEffect(() => {
    const timer = setTimeout(() => editor.state.target && editor.select(editor.state.target), 350);
    return () => clearTimeout(timer);
  }, [device, editor]);

  return (
    <div className="flex min-w-0 flex-col bg-head">
      {viewing && (
        <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-ink-900 px-4 py-2.5 text-sm text-surface">
          <History size={18} aria-hidden className="shrink-0 text-sun-400" />
          <p className="min-w-0 flex-1">
            You are looking at the design of <strong>{dateTime(viewing.published_at)}</strong>. Your draft is unchanged.
          </p>
          <Button size="sm" variant="white" onClick={() => open({ kind: 'history' })}>
            All versions
          </Button>
          <Button size="sm" variant="yellow" onClick={() => view(null)}>
            Back to my draft
          </Button>
        </div>
      )}
      {interactive && !viewing && (
        <p role="status" className="flex items-center justify-center gap-2 bg-brand-700 px-4 py-1.5 text-[13px] font-medium text-on-brand">
          <MousePointerClick size={16} aria-hidden /> Trying the page like a visitor. Switch it off to edit again.
        </p>
      )}
      <div className="relative min-h-0 flex-1 p-3">
        <div ref={measure} className="flex size-full items-center justify-center overflow-hidden">
          {room.width > 0 && (
            <div className={cn('relative shrink-0 overflow-hidden bg-white shadow-lift', device === 'desktop' ? 'rounded-xl' : 'rounded-[26px] ring-6 ring-ink-900')} style={{ width: width * scale, height: height * scale }}>
              <iframe
                ref={preview.frame}
                title="Preview of the shop"
                src={PREVIEW_URL}
                style={{ width, height, transform: `scale(${scale})` }}
                className={cn('block max-w-none origin-top-left border-0 transition-opacity duration-300', preview.isReady ? 'opacity-100' : 'opacity-0')}
              />
              {!preview.isReady && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
                  {preview.isLate ? (
                    <>
                      <TriangleAlert size={30} className="text-amber-ink" aria-hidden />
                      <p className="max-w-72">The preview is not answering. Your design is safe, and you can go on changing it.</p>
                      <Button variant="outline" icon={<RefreshCw size={16} />} onClick={preview.reload}>
                        Load it again
                      </Button>
                    </>
                  ) : (
                    <Spinner size={30} label="Loading the preview" />
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        {error && (
          <div role="alert" className="absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-xl bg-ink-900 py-2 pr-2 pl-4 text-sm text-surface shadow-pop">
            <span>Products and categories could not be loaded: {error}</span>
            <Button size="sm" variant="white" onClick={reloadData}>
              Try again
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
