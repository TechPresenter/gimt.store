'use client';

import { EyeOff, TriangleAlert } from 'lucide-react';
import { Grip } from '@/components/admin/design/controls/item-list';
import { moved, useSortable } from '@/components/admin/design/controls/sortable';
import { cn } from '@/lib/cn';
import { excerpt } from '@/lib/admin/email/design';
import { mailIcon } from '@/lib/admin/email/icons';
import type { BlockSchema, MailBlock, MailDesign } from '@/types/email';

interface StructureProps {
  design: MailDesign;
  schemas: BlockSchema[];
  selected: string | null;
  onSelect: (id: string) => void;
  onChange: (design: MailDesign) => void;
  /** Ids of blocks with a mistake or a warning. */
  marked: Set<string>;
  readOnly: boolean;
}

/** The mail as a list: the easy way to move blocks far, and to find those that show nothing at the moment. */
export function MailStructure({ design, onChange, ...rest }: StructureProps) {
  if (!design.blocks.length) return <p className="px-4 py-4 text-[13px] text-ink-500">The mail is empty. Add a block from the library.</p>;
  return (
    <div className="h-full overflow-y-auto overscroll-contain px-3 py-3">
      <BlockRows label="Blocks of the mail" blocks={design.blocks} onChange={(blocks) => onChange({ ...design, blocks })} {...rest} />
    </div>
  );
}

type RowsProps = Omit<StructureProps, 'design' | 'onChange'> & { label: string; blocks: MailBlock[]; onChange: (blocks: MailBlock[]) => void };

function BlockRows({ label, blocks, onChange, ...rest }: RowsProps) {
  const { schemas, selected, onSelect, marked, readOnly } = rest;
  const nameOf = (index: number) => schemas.find((schema) => schema.key === blocks[index]?.type)?.label ?? `Block ${index + 1}`;
  const sort = useSortable({ count: blocks.length, nameOf, onMove: (from, to) => onChange(moved(blocks, from, to)) });
  return (
    <>
      <ul ref={sort.list} aria-label={label} className="grid grid-cols-1 gap-1">
        {blocks.map((block, index) => {
          const schema = schemas.find((item) => item.key === block.type);
          const Glyph = mailIcon(schema?.icon ?? '');
          const text = excerpt(block);
          return (
            <li key={block.id} style={sort.styleOf(index)} className={cn('min-w-0 rounded-lg', sort.isDragged(index) && 'bg-surface shadow-lift')}>
              <div className={cn('flex min-h-10 items-center rounded-lg border', selected === block.id ? 'border-brand-500 bg-brand-50' : 'border-transparent hover:bg-soft')}>
                {readOnly ? <span className="w-2" /> : <Grip {...sort.grip(index)} className="w-6!" />}
                <button type="button" aria-current={selected === block.id ? 'true' : undefined} onClick={() => onSelect(block.id)} className="flex min-w-0 flex-1 items-center gap-2 py-1.5 pr-2 text-left">
                  <Glyph size={16} aria-hidden className="shrink-0 text-brand-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] leading-tight font-medium text-ink-900">{nameOf(index)}</span>
                    {text && <span className="block truncate text-xs text-ink-500">{text}</span>}
                  </span>
                  {block.show_if && <EyeOff size={14} aria-label="Shown on a condition" className="shrink-0 text-ink-500" />}
                  {marked.has(block.id) && <TriangleAlert size={15} aria-label="Needs attention" className="shrink-0 text-amber-ink" />}
                </button>
              </div>
              {block.columns?.map((inner, column) => (
                <div key={column} className="mt-1 ml-5 border-l-2 border-brand-100 pl-2">
                  <p className="py-0.5 text-xs text-ink-500">Column {column + 1}{!inner.length && ': empty'}</p>
                  <BlockRows {...rest} label={`Column ${column + 1}`} blocks={inner} onChange={(next) => onChange(blocks.with(index, { ...block, columns: block.columns?.with(column, next) }))} />
                </div>
              ))}
            </li>
          );
        })}
      </ul>
      <p role="status" className="sr-only">{sort.status}</p>
    </>
  );
}
