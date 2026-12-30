'use client';

import { Check, EllipsisVertical, Pencil, Trash2, X } from 'lucide-react';
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { Alert } from '@/components/ui/alert';
import { Button, IconButton } from '@/components/ui/button';
import { Dropdown } from '@/components/ui/dropdown';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { date } from '@/lib/format';
import type { SavedBlock } from '@/types/design';
import { useControls } from './context';

/** Card with a drawing and a name, to choose from in the library and among the popup templates. */
export const PICK_CARD = 'group flex h-full w-full flex-col overflow-hidden rounded-xl border border-line bg-surface text-left transition enabled:hover:-translate-y-0.5 enabled:hover:border-brand-400 enabled:hover:shadow-lift disabled:cursor-not-allowed disabled:opacity-55';

export function useBlocks(kind: SavedBlock['kind']) {
  const { data, error, reload } = useAdminData<SavedBlock[]>('/design/blocks');
  return { blocks: data?.filter((block) => block.kind === kind) ?? null, error, reload };
}

interface SavedBlocksProps extends ReturnType<typeof useBlocks> {
  /** Lower case words that must be in the name. */
  query: string;
  onPick: (block: SavedBlock) => void;
  /** Why a block cannot be used at present. */
  blocked?: (block: SavedBlock) => string | null;
  drawing: (block: SavedBlock) => ReactNode;
  /** Where a block comes from. */
  how: string;
}

export function SavedBlocks({ blocks, error, reload, query, onPick, blocked, drawing, how }: SavedBlocksProps) {
  if (error) return <Alert tone="error" action={<Button size="sm" variant="outline" onClick={reload}>Try again</Button>}>{error.message}</Alert>;
  if (!blocks) return <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40 rounded-xl" />)}</div>;
  const found = blocks.filter((block) => query.split(/\s+/).every((word) => block.name.toLowerCase().includes(word)));
  if (!found.length) return <EmptyState compact icon={<Pencil />} title={blocks.length ? 'No saved block has this name' : 'Nothing saved yet'} text={blocks.length ? undefined : how} />;
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {found.map((block) => (
        <Block key={block.id} block={block} reason={blocked?.(block) ?? null} onPick={() => onPick(block)} onChanged={reload}>
          {drawing(block)}
        </Block>
      ))}
    </ul>
  );
}

function Block({ block, reason, onPick, onChanged, children }: { block: SavedBlock; reason: string | null; onPick: () => void; onChanged: () => void; children: ReactNode }) {
  const { disabled } = useControls();
  const confirm = useConfirm();
  const [name, setName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function rename(e: SyntheticEvent) {
    e.preventDefault();
    if (!name?.trim()) return setError('Enter a name.');
    setBusy(true);
    try {
      await adminApi.put(`/design/blocks/${block.id}`, { name: name.trim() });
      setName(null);
      setError(null);
      onChanged();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  const remove = () =>
    confirm({ title: `Delete “${block.name}”?`, text: 'Places where you used it already keep their copy.', confirmLabel: 'Delete saved block', danger: true, run: () => adminApi.del(`/design/blocks/${block.id}`) }).then((yes) => yes && onChanged());

  return (
    <li className="relative">
      {name === null ? (
        <>
          <button type="button" disabled={!!reason} onClick={onPick} className={PICK_CARD}>
            {children}
            <span className={cn('block border-t border-line p-3', !disabled && 'pr-10')}>
              <span className="block truncate text-[13px] font-semibold text-ink-900">{block.name}</span>
              <span className="block text-xs text-ink-500">{reason ?? `Saved on ${date(block.created_at)}`}</span>
            </span>
          </button>
          {!disabled && (
            <span className="absolute right-1.5 bottom-3">
              <Dropdown
                align="end"
                label={`More for ${block.name}`}
                trigger={<EllipsisVertical size={16} />}
                triggerClass="flex size-8 items-center justify-center rounded-lg text-ink-600 hover:bg-brand-50 hover:text-brand-700"
                items={[{ label: 'Rename', icon: <Pencil size={16} />, onSelect: () => setName(block.name) }, { label: 'Delete', icon: <Trash2 size={16} />, danger: true, onSelect: () => void remove() }]}
              />
            </span>
          )}
        </>
      ) : (
        <form onSubmit={rename} className="overflow-hidden rounded-xl border border-brand-400 bg-surface">
          {children}
          <span className="flex items-center gap-0.5 border-t border-line p-1.5">
            <input ref={(el) => el?.focus()} aria-label="Name of the saved block" aria-invalid={!!error} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className="h-8 min-w-0 flex-1 rounded-lg border border-line px-2 text-base md:text-[13px]" />
            <IconButton type="submit" size="sm" label="Save the name" icon={<Check size={16} />} disabled={busy} />
            <IconButton size="sm" label="Keep the old name" icon={<X size={16} />} onClick={() => setName(null)} />
          </span>
          {error && <p role="alert" className="px-3 pb-2 text-xs font-medium text-rose">{error}</p>}
        </form>
      )}
    </li>
  );
}
