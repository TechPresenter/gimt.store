'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Loaded } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { adminApi } from '@/lib/admin/api';
import { Autosave, dropBackup, readBackup } from '@/lib/admin/design/autosave';
import { sectionsOf, targetId, type Target } from '@/lib/admin/design/document';
import { Editor } from '@/lib/admin/design/editor';
import { isSame } from '@/lib/admin/design/paths';
import { EditorContext, useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { DEFAULT_DOC } from '@/lib/design/defaults';
import { dateTime } from '@/lib/format';
import type { DesignState, DesignVersionDetail, PreviewPage } from '@/types/design';
import { ControlsProvider } from './controls';
import { StudioContext, useStudio, type Device, type Dialog, type StudioUi } from './studio-ui';
import { useRemove } from './use-remove';

interface DesignWorkspaceProps {
  /** Page and part to start with. */
  view?: { page: PreviewPage; target: Target | null };
  startDevice?: Device;
  /** Leads to the place where a part can be changed; without it the part is selected. */
  onShow?: (editor: Editor, target: Target, field: string | null) => void;
  /** Below this address the workspace stays open, so links there need not wait for the last save. */
  within?: string;
  skeleton: ReactNode;
  children: ReactNode;
}

/** Loads the design and keeps the one open document for everything inside: history, saving, windows and the values the controls need. */
export function DesignWorkspace({ skeleton, ...props }: DesignWorkspaceProps) {
  const state = useAdminData<DesignState>('/design');
  return (
    <Loaded of={state} skeleton={skeleton}>
      {(data) => (data.doc.schema === DEFAULT_DOC.schema ? <Workspace {...props} initial={data} /> : <Renewed skeleton={skeleton} />)}
    </Loaded>
  );
}

/** This window was open while the editor got a new version of the document: the last changes are sent, then it starts afresh. */
function Renewed({ skeleton }: { skeleton: ReactNode }) {
  useEffect(() => {
    const timer = setTimeout(() => location.reload(), 2500);
    return () => clearTimeout(timer);
  }, []);
  return skeleton;
}

function Workspace({ initial, view, children, ...props }: Omit<DesignWorkspaceProps, 'skeleton'> & { initial: DesignState }) {
  const { user, can } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const [editor] = useState(() => new Editor(initial, can('appearance', 'edit'), view));
  const [autosave] = useState(() => new Autosave(editor, user.id, (name) => toast.info(name && name !== user.name ? `${name} has changed the design. You see the newest version.` : 'The design was changed in another window. You see the newest version.')));

  useEffect(() => autosave.start(), [autosave]);

  // Work that did not reach the server before the page was closed or loaded again.
  useEffect(() => {
    const backup = editor.canEdit ? readBackup(user.id) : null;
    if (!backup) return;
    if (isSame(backup.doc, initial.doc)) return dropBackup();
    if (backup.doc.schema !== initial.doc.schema) {
      // Written by an earlier version of the editor: the server brings it up to date.
      void adminApi.put('/design', { doc: backup.doc, revision: backup.revision }).then(() => (dropBackup(), location.reload()), dropBackup);
      return;
    }
    const bringBack = () => {
      editor.apply(backup.doc, { label: 'Changes from before the page was closed' });
      toast.success('Your last changes are back.', { label: 'Undo', onClick: () => editor.undo() });
    };
    if (backup.revision === initial.revision) return bringBack();
    void confirm({
      title: 'Bring back unsaved changes?',
      text: `This browser still has changes you made on ${dateTime(backup.at)}. ${initial.saved_by ?? 'Somebody'} has saved a newer design since then, which your version would replace.`,
      confirmLabel: 'Use my changes',
    }).then((yes) => (yes ? bringBack() : dropBackup()));
  }, [editor, initial, user.id, toast, confirm]);

  return (
    <EditorContext value={editor}>
      <Shared {...props} editor={editor} autosave={autosave}>
        {children}
      </Shared>
    </EditorContext>
  );
}

function Shared({ editor, autosave, startDevice = 'desktop', onShow, within, children }: Omit<DesignWorkspaceProps, 'skeleton' | 'view'> & { editor: Editor; autosave: Autosave }) {
  const [device, setDevice] = useState<Device>(startDevice);
  const [interactive, setInteractive] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [viewing, setViewing] = useState<DesignVersionDetail | null>(null);
  const [gone, setGone] = useState<StudioUi['gone']>(null);
  const player = useRef<StudioUi['player']['current']>(null);
  useLeaveGuard(autosave, within);

  const ui = useMemo<StudioUi>(
    () => ({
      autosave, device, setDevice, interactive, setInteractive, dialog, viewing, gone, setGone, player,
      show: (target, field) => (onShow ? onShow(editor, target, field) : editor.select(target, field)),
      open: setDialog,
      close: () => setDialog(null),
      view: setViewing,
      replay: (part) => player.current?.(part),
    }),
    [editor, autosave, onShow, device, interactive, dialog, viewing, gone],
  );

  const { colors, fonts } = useEditorState((state) => state.doc.theme);
  const hi = useEditorState((state) => state.doc.hi);
  const pages = useEditorState((state) => state.doc.pages);
  const popups = useEditorState((state) => state.doc.popups);
  const controls = useMemo(
    () => ({
      palette: [...new Set(Object.values(colors))],
      fonts,
      hi,
      setHi: (english: string, hindi: string | null) => editor.translate(english, hindi),
      disabled: !editor.canEdit,
      schema: editor.schema,
      showDevice: setDevice,
      pages: pages.map(({ slug, title }) => ({ slug, title })),
      popups: popups.flatMap(({ name, trigger }) => (trigger.type === 'click' && trigger.selector ? [{ name, selector: trigger.selector }] : [])),
    }),
    [colors, fonts, hi, pages, popups, editor],
  );

  return (
    <StudioContext value={ui}>
      <ControlsProvider value={controls}>{children}</ControlsProvider>
    </StudioContext>
  );
}

/** Links wait for the last save. Closing the tab asks first when a change cannot be saved at the moment; otherwise the backup is enough. */
function useLeaveGuard(autosave: Autosave, within?: string): void {
  const router = useRouter();
  const phase = useEditorState((state) => state.save.phase);
  useEffect(() => {
    if (phase === 'saved') return;
    const onUnload = (event: BeforeUnloadEvent) => phase !== 'waiting' && phase !== 'saving' && event.preventDefault();
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element).closest('a');
      if (!link || link.target || event.button || event.metaKey || event.ctrlKey || link.origin !== location.origin || (within && link.pathname.startsWith(within))) return;
      event.preventDefault();
      event.stopPropagation();
      void autosave.save().then(() => router.push(link.pathname + link.search + link.hash));
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [phase, autosave, within, router]);
}

const isTyping = (element: Element | null) => !!element && (element.matches('input, textarea, select') || (element as HTMLElement).isContentEditable);

/**
 * Shortcuts for the open document. Returns the handler for the keys that the preview passes on. `own` is asked first, while
 * no window is open and nobody is typing, and says whether it has dealt with the key.
 */
export function useDesignKeys(own?: (event: KeyboardEvent) => boolean): (event: KeyboardEvent) => void {
  const editor = useEditor();
  const ui = useStudio();
  const remove = useRemove();
  const onKey = useCallback((event: KeyboardEvent) => handleKey(event, editor, ui, remove, own), [editor, ui, remove, own]);
  useEffect(() => {
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onKey]);
  return onKey;
}

function handleKey(event: KeyboardEvent, editor: Editor, ui: StudioUi, remove: (target: string) => void, own?: (event: KeyboardEvent) => boolean): void {
  if (event.defaultPrevented) return;
  const { target: selected, doc, page } = editor.state;
  const element = (event.target as Node | null)?.ownerDocument?.activeElement ?? null;
  const isText = (element as HTMLElement | null)?.isContentEditable ?? false;
  const isOverlay = !!document.querySelector('dialog[open]:not([data-preview]), [popover=auto]:popover-open');
  const command = event.ctrlKey || event.metaKey;
  const key = event.key.toLowerCase();
  const run = (action: () => void) => {
    event.preventDefault();
    action();
  };

  if (command && key === 's') return run(() => void ui.autosave.save());
  if (isOverlay) return;
  if (ui.viewing) return key === 'escape' ? run(() => ui.view(null)) : undefined;
  // Formatted text and texts in the preview have their own history while the cursor is in them.
  if (command && !isText && (key === 'z' || key === 'y')) return run(() => (key === 'y' || event.shiftKey ? editor.redo() : editor.undo()));
  if (isTyping(element)) return;
  if (own?.(event)) return event.preventDefault();
  if (!command && key === '?') return run(() => ui.open({ kind: 'keys' }));
  if (key === 'escape' && selected) return run(() => editor.select(null));
  if (!editor.canEdit || !selected?.startsWith('section:')) return;
  const id = targetId(selected);
  if (command && key === 'd') return run(() => editor.copySection(id));
  if (event.altKey && (key === 'arrowup' || key === 'arrowdown')) return run(() => editor.moveSection(id, key === 'arrowup' ? 'up' : 'down'));
  if (!command && key === 'h') return run(() => editor.toggleSection(id));
  if (key === 'delete' || key === 'backspace') return run(() => remove(selected));
  if (key === 'arrowdown' || key === 'arrowup') {
    const list = sectionsOf(doc, page);
    const next = list[list.findIndex((section) => section.id === id) + (key === 'arrowdown' ? 1 : -1)];
    if (next && element === document.body) run(() => editor.select(`section:${next.id}`));
  }
}
