'use client';

import {
  Check, ChevronDown, CircleAlert, CloudOff, ExternalLink, Ellipsis, Eye, FileText, History, House, Keyboard, Monitor, MousePointerClick, Plus, Redo2, RotateCcw, Share2, Smartphone, Tablet, Tags, Undo, Undo2, UploadCloud,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { useToast } from '@/components/providers/toast';
import { Button, IconButton } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { Spinner } from '@/components/ui/spinner';
import { timeAgo } from '@/lib/admin/dates';
import { isFull, locate, pageName, pagePath } from '@/lib/admin/design/document';
import { fieldName } from '@/lib/admin/design/fields';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { cn } from '@/lib/cn';
import type { PreviewPage } from '@/types/design';
import { useStudio, type Device } from './studio-ui';
import { useDesignActions } from './use-design-actions';

/** Parts of the bar above the open design, shared by the design studio and the Appearance section. */

export const UndoRedo = () => {
  const editor = useEditor();
  const { viewing } = useStudio();
  const undo = useEditorState((state) => state.past.at(-1)?.label);
  const redo = useEditorState((state) => state.future.at(-1)?.label);
  if (!editor.canEdit) return null;
  return (
    <>
      <IconButton label="Undo" title={undo ? `Undo: ${undo} (Ctrl+Z)` : 'Nothing to undo'} icon={<Undo2 size={19} />} disabled={!undo || !!viewing} onClick={() => editor.undo()} />
      <IconButton label="Redo" title={redo ? `Redo: ${redo} (Ctrl+Y)` : 'Nothing to redo'} icon={<Redo2 size={19} />} disabled={!redo || !!viewing} onClick={() => editor.redo()} />
    </>
  );
};

export const DEVICES = [
  ['desktop', 'Computer', Monitor],
  ['tablet', 'Tablet', Tablet],
  ['phone', 'Phone', Smartphone],
] as const satisfies [Device, string, unknown][];

export function DeviceSwitch() {
  const { device, setDevice } = useStudio();
  return (
    <div role="group" aria-label="Screen size" className="flex rounded-xl bg-brand-50 p-1">
      {DEVICES.map(([key, label, Icon]) => (
        <button
          key={key}
          type="button"
          aria-pressed={device === key}
          title={label}
          onClick={() => setDevice(key)}
          className={cn('flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold transition-colors', device === key ? 'bg-surface text-brand-700 shadow-card' : 'text-ink-600 hover:text-brand-700')}
        >
          <Icon size={17} aria-hidden />
          <span className="sr-only 2xl:not-sr-only">{label}</span>
        </button>
      ))}
    </div>
  );
}

export function TryButton() {
  const { interactive, setInteractive, viewing } = useStudio();
  return (
    <button
      type="button"
      aria-pressed={interactive}
      disabled={!!viewing}
      title="Use menus, sliders and links like a visitor"
      onClick={() => setInteractive(!interactive)}
      className={cn('flex h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-[13px] font-semibold transition-colors disabled:opacity-45', interactive ? 'bg-brand-600 text-on-brand' : 'text-ink-600 hover:bg-brand-50 hover:text-brand-700')}
    >
      <MousePointerClick size={18} aria-hidden /> Try it
    </button>
  );
}

/** The page the preview shows. `onOpen` follows the choice of the owner. */
export function PageMenu({ onOpen, className }: { onOpen?: () => void; className?: string }) {
  const editor = useEditor();
  const { open, viewing } = useStudio();
  const doc = useEditorState((state) => state.doc);
  const page = useEditorState((state) => state.page);
  const Icon = page === 'home' ? House : page === 'offers' ? Tags : FileText;
  const entry = (key: PreviewPage, icon: ReactNode) => ({
    key,
    label: pageName(doc, key),
    icon,
    checked: key === page,
    onSelect: () => {
      editor.openPage(key);
      onOpen?.();
    },
  });

  return (
    <Dropdown
      label={`Page: ${pageName(doc, page)}`}
      triggerClass={cn('flex h-10 max-w-56 min-w-0 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-ink-900 hover:border-brand-300', viewing && 'pointer-events-none opacity-50', className)}
      menuClass="w-64"
      trigger={
        <>
          <Icon size={17} aria-hidden className="shrink-0 text-brand-600" />
          <span className="truncate">{pageName(doc, page)}</span>
          <ChevronDown size={16} aria-hidden className="shrink-0 text-ink-500" />
        </>
      }
      items={[
        entry('home', <House size={16} />),
        entry('offers', <Tags size={16} />),
        ...(doc.pages.length ? [null, ...doc.pages.map(({ id }) => entry(`page:${id}`, <FileText size={16} />))] : []),
        ...(editor.canEdit ? [null, { label: 'New page', icon: <Plus size={16} />, disabled: isFull('pages', doc.pages.length), onSelect: () => open({ kind: 'new-page' }) }] : []),
      ]}
    />
  );
}

const STATUS = 'flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-[13px] font-medium whitespace-nowrap';

export function SaveStatus() {
  const editor = useEditor();
  const { autosave, show } = useStudio();
  const doc = useEditorState((state) => state.doc);
  const { phase, hasChanges, savedAt, publishedAt, errors, message } = useEditorState((state) => state.save);

  if (!editor.canEdit) {
    return (
      <span title="Your role can look at the design but not change it" className={cn(STATUS, 'bg-tile-9 text-blue-ink')}>
        <Eye size={16} aria-hidden /> <span className="max-sm:sr-only">View only</span>
      </span>
    );
  }
  if (phase === 'offline') {
    return (
      <button type="button" title={`${message ?? ''} Your changes are kept in this browser and sent as soon as possible. Click to try now.`.trim()} onClick={() => void autosave.save()} className={cn(STATUS, 'bg-amber-soft text-amber-ink hover:brightness-95')}>
        <CloudOff size={16} aria-hidden /> <span role="status">Not saved yet, trying again</span>
      </button>
    );
  }
  if (phase === 'refused') {
    const paths = Object.keys(errors);
    return (
      <Dropdown
        align="end"
        label="Show what cannot be saved"
        triggerClass={cn(STATUS, 'bg-rose-soft text-rose-ink hover:brightness-95')}
        trigger={
          <>
            <CircleAlert size={16} aria-hidden /> <span role="status">Please correct {paths.length || 1}</span>
          </>
        }
        header={<p className="max-w-72">{paths.length ? 'These values cannot be saved. The rest waits for them.' : message}</p>}
        menuClass="max-w-88"
        items={paths.map((path) => {
          const { target, field } = locate(doc, path);
          return {
            key: path,
            label: (
              <>
                <span className="block">{fieldName(editor, target, field)}</span>
                <span className="block text-xs font-normal text-ink-500">{errors[path]}</span>
              </>
            ),
            onSelect: () => show(target, field),
          };
        })}
      />
    );
  }
  if (phase !== 'saved') {
    return (
      <span role="status" className={cn(STATUS, 'text-ink-500')}>
        <Spinner size={15} /> <span className="max-sm:sr-only">Saving</span>
      </span>
    );
  }
  return (
    <span role="status" title={[savedAt && `Saved ${timeAgo(savedAt)}`, publishedAt && `published ${timeAgo(publishedAt)}`].filter(Boolean).join(', ')} className={cn(STATUS, 'text-ink-600')}>
      {hasChanges ? <span aria-hidden className="size-2 rounded-full bg-[#f59e0b]" /> : <Check size={16} aria-hidden className="text-mint" />}
      <span className="max-sm:sr-only">{hasChanges ? 'Draft saved' : 'Live in the shop'}</span>
    </span>
  );
}

export const VersionsButton = () => {
  const { open } = useStudio();
  return <IconButton label="Earlier versions" icon={<History size={19} />} onClick={() => open({ kind: 'history' })} />;
};

export function MoreMenu() {
  const editor = useEditor();
  const confirm = useConfirm();
  const toast = useToast();
  const { open } = useStudio();
  const { discard } = useDesignActions();
  const doc = useEditorState((state) => state.doc);
  const page = useEditorState((state) => state.page);
  const { phase, hasChanges } = useEditorState((state) => state.save);

  const onDiscard = () =>
    confirm({
      title: 'Throw away all changes?',
      text: 'The draft becomes the same as the shop again. If you change your mind, the undo arrow brings your work back while this window is open.',
      confirmLabel: 'Throw away changes',
      danger: true,
      run: discard,
    }).then((yes) => yes && toast.info('The draft is the same as the shop again.', { label: 'Undo', onClick: () => editor.undo() }));

  return (
    <Dropdown
      label="More"
      align="end"
      trigger={<Ellipsis size={20} aria-hidden />}
      triggerClass="flex size-10 shrink-0 items-center justify-center rounded-btn text-ink-900 hover:bg-brand-50 hover:text-brand-700"
      menuClass="w-64"
      items={[
        { label: 'Open the draft in a new tab', icon: <Share2 size={16} />, onSelect: () => window.open(`/admin/design/preview?page=${encodeURIComponent(page)}`, '_blank', 'noopener') },
        { label: 'Open this page in the shop', icon: <ExternalLink size={16} />, onSelect: () => window.open(pagePath(doc, page), '_blank', 'noopener') },
        { label: 'Earlier versions', icon: <History size={16} />, onSelect: () => open({ kind: 'history' }) },
        { label: 'Tips and shortcuts', icon: <Keyboard size={16} />, onSelect: () => open({ kind: 'keys' }) },
        ...(editor.canEdit
          ? [
              null,
              { label: 'Throw away all changes', icon: <Undo size={16} />, disabled: phase === 'saved' && !hasChanges, onSelect: () => void onDiscard() },
              { label: 'Back to the original design', icon: <RotateCcw size={16} />, danger: true, onSelect: () => open({ kind: 'reset', part: 'all' }) },
            ]
          : []),
      ]}
    />
  );
}

export function PublishButton({ className }: { className?: string }) {
  const editor = useEditor();
  const { open, viewing } = useStudio();
  const { phase, hasChanges } = useEditorState((state) => state.save);
  if (!editor.canEdit) return null;
  return (
    <Button icon={<UploadCloud size={18} />} disabled={!!viewing || (phase === 'saved' && !hasChanges)} onClick={() => open({ kind: 'publish' })} className={className}>
      Publish
    </Button>
  );
}
