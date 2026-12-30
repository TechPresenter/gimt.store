'use client';

import { CircleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Target } from '@/lib/admin/design/document';
import { useEditor, useEditorState } from '@/lib/admin/design/use-editor';
import { cn } from '@/lib/cn';

interface PartRowProps {
  isOn: boolean;
  onOpen: () => void;
  Icon: LucideIcon;
  title: string;
  note: ReactNode;
  /** Visitors do not see it at the moment. */
  muted?: boolean;
  /** Badges at the end of the text. */
  badges?: ReactNode;
  /** Grip in front; buttons that appear at the end while the row is used. */
  before?: ReactNode;
  after?: ReactNode;
}

/** One entry of the lists at the left. A click opens it in the inspector. */
export function PartRow({ isOn, onOpen, Icon, title, note, muted, badges, before, after }: PartRowProps) {
  return (
    <div className={cn('group relative flex items-center rounded-xl border pr-1.5 transition-colors', isOn ? 'border-brand-400 bg-brand-50' : 'border-transparent hover:bg-soft')}>
      {before}
      <button type="button" aria-current={isOn || undefined} onClick={onOpen} className={cn('flex min-h-13 min-w-0 flex-1 items-center gap-2.5 rounded-xl py-1.5 text-left', before ? 'pl-1' : 'pl-2.5')}>
        <span className={cn('flex size-8.5 shrink-0 items-center justify-center rounded-lg', isOn ? 'bg-brand-600 text-on-brand' : 'bg-brand-50 text-brand-700')}>
          <Icon size={18} aria-hidden />
        </span>
        <span className={cn('min-w-0 flex-1 leading-tight', muted && 'opacity-55')}>
          <span className="block truncate text-[13.5px] font-semibold text-ink-900">{title}</span>
          <span className="mt-0.5 block truncate text-xs text-ink-500">{note}</span>
        </span>
        {badges}
      </button>
      {after && (
        <span className={cn('absolute inset-y-px right-px flex items-center rounded-r-[11px] pr-1 pl-2 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:static pointer-coarse:opacity-100', isOn ? 'bg-brand-50' : 'bg-soft')}>{after}</span>
      )}
    </div>
  );
}

export const MENU_BUTTON = 'flex h-8 w-7 items-center justify-center rounded-lg text-ink-500 hover:bg-surface hover:text-brand-700';

/** Small sign with an explanation for the mouse and for screen readers. */
export const Sign = ({ Icon, text, className }: { Icon: LucideIcon; text: string; className?: string }) => (
  <span title={text} className={cn('shrink-0', className)}>
    <Icon size={16} aria-hidden />
    <span className="sr-only">{text}</span>
  </span>
);

/** Appears when a value of the part is missing or was refused. */
export function ProblemSign({ target }: { target: Target }) {
  const editor = useEditor();
  const count = useEditorState(({ save }) => new Set([...Object.keys(save.problems), ...Object.keys(save.errors)].filter((path) => editor.ownerOf(path) === target)).size);
  return count > 0 && <Sign Icon={CircleAlert} text={count === 1 ? 'Something is missing here' : `${count} things are missing here`} className="text-rose" />;
}
