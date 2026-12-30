'use client';

import { useState } from 'react';
import { mailIcon } from '@/lib/admin/email/icons';
import type { BlockSchema } from '@/types/email';
import type { Dragged } from './canvas';

interface LibraryProps {
  blocks: BlockSchema[];
  onAdd: (schema: BlockSchema) => void;
  onDrag: (dragged: Dragged | null) => void;
  /** Where a click puts the block. */
  hint: string;
}

const GROUPS: BlockSchema['group'][] = ['Content', 'Layout', 'Shop', 'Order'];
const TITLES: Record<BlockSchema['group'], string> = { Content: 'Content', Layout: 'Layout', Shop: 'From your shop', Order: 'About this occasion' };

/** Blocks to click or to drag into the mail. */
export function BlockLibrary({ blocks, onAdd, onDrag, hint }: LibraryProps) {
  const [shown, setShown] = useState<BlockSchema | null>(null);
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-4">
        <p className="text-[13px] text-ink-500">Drag a block into the mail, or click it. {hint}</p>
        {GROUPS.map((group) => {
          const items = blocks.filter((block) => block.group === group);
          return items.length > 0 && (
            <section key={group} className="mt-4">
              <h3 className="text-xs font-semibold text-ink-500">{TITLES[group]}</h3>
              <ul className="mt-2 grid grid-cols-2 gap-2">
                {items.map((block) => {
                  const Glyph = mailIcon(block.icon);
                  return (
                    <li key={block.key}>
                      <button
                        type="button"
                        draggable
                        aria-description={block.description}
                        onClick={() => onAdd(block)}
                        onPointerEnter={() => setShown(block)}
                        onFocus={() => setShown(block)}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/plain', block.label);
                          e.dataTransfer.effectAllowed = 'copy';
                          // Chrome gives up a drag when the page changes in the same moment.
                          setTimeout(() => onDrag({ kind: 'new', schema: block }));
                        }}
                        onDragEnd={() => onDrag(null)}
                        className="flex h-19 w-full cursor-grab flex-col items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-1 text-center transition hover:border-brand-400 hover:bg-brand-50 active:cursor-grabbing"
                      >
                        <Glyph size={20} aria-hidden className="text-brand-600" />
                        <span className="text-[13px] leading-tight font-medium text-ink-900">{block.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <p aria-hidden className="min-h-14 border-t border-line bg-soft px-4 py-2.5 text-[13px] leading-snug text-ink-600">
        {shown ? <><b className="font-semibold text-ink-900">{shown.label}:</b> {shown.description}</> : 'Point at a block to read what it does.'}
      </p>
    </div>
  );
}
