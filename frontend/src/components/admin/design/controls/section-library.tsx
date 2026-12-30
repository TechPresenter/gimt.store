'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/overlay';
import { cn } from '@/lib/cn';
import type { NewSection, SavedBlock, SectionSchema, SectionType } from '@/types/design';
import { useControls } from './context';
import { PICK_CARD, SavedBlocks, useBlocks } from './saved-blocks';
import { SectionThumb } from './section-thumb';

export interface SectionLibraryProps {
  open: boolean;
  onClose: () => void;
  /** A type, whose `blank` is in the schema, or a saved block with its data. */
  onPick: (choice: SectionType | SavedBlock) => void;
  /** Types on the page already: those that may appear once are switched off. */
  usedTypes: SectionType[];
}

const ALL = 'All';
const SAVED = 'Saved by you';

/** Dialog with a drawing of every section type and the sections that were saved for reuse. */
export function SectionLibrary({ open, onClose, ...props }: SectionLibraryProps) {
  return (
    <Modal open={open} onClose={onClose} size="xl" title="Add a section" description="It arrives with sample content, ready to change.">
      <Library {...props} />
    </Modal>
  );
}

function Library({ onPick, usedTypes }: Pick<SectionLibraryProps, 'onPick' | 'usedTypes'>) {
  const { schema } = useControls();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<string>(ALL);
  const saved = useBlocks('section');
  const words = query.trim().toLowerCase();
  const isUsedUp = (type: SectionType) => usedTypes.includes(type) && !schema.sections.find((section) => section.type === type)?.repeatable;
  const found = schema.sections.filter((section) => (group === ALL || section.group === group) && words.split(/\s+/).every((word) => `${section.label} ${section.description} ${section.group}`.toLowerCase().includes(word)));
  const groups = [...new Set(schema.sections.map((section) => section.group))];

  return (
    <div className="min-h-[60dvh]">
      <div className="sticky -top-1 z-10 -mx-1 grid gap-2.5 bg-surface px-1 pt-1 pb-3">
        <Input type="search" leading={<Search size={18} />} data-autofocus aria-label="Search sections" placeholder="What do you want to show? For example: banner, video, coupons" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div role="group" aria-label="Kind of section" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-1">
          {[ALL, ...groups, SAVED].map((name) => (
            <button key={name} type="button" aria-pressed={name === group} onClick={() => setGroup(name)} className={cn('h-8 shrink-0 rounded-full px-3.5 text-[13px] font-medium transition-colors', name === group ? 'bg-brand-600 text-on-brand' : 'bg-brand-50 text-brand-800 hover:bg-brand-100')}>
              {name}
              {name === SAVED && !!saved.blocks?.length && ` (${saved.blocks.length})`}
            </button>
          ))}
        </div>
      </div>
      {group === SAVED ? (
        <SavedBlocks
          {...saved}
          query={words}
          onPick={onPick}
          how="Open a section of your page and choose “Save for reuse”. It then waits here for every other page."
          blocked={(block) => (isUsedUp((block.data as NewSection).type) ? 'Already on this page' : null)}
          drawing={(block) => <SectionThumb type={(block.data as NewSection).type} />}
        />
      ) : found.length ? (
        groups.filter((name) => found.some((section) => section.group === name)).map((name) => (
          <section key={name} className="mb-6">
            <h3 className="mb-2.5 text-sm text-ink-600">{name}</h3>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {found.filter((section) => section.group === name).map((section) => (
                <li key={section.type}>
                  <TypeCard section={section} isUsedUp={isUsedUp(section.type)} onPick={() => onPick(section.type)} />
                </li>
              ))}
            </ul>
          </section>
        ))
      ) : (
        <EmptyState compact icon={<Search />} title="No section fits these words" text="Try a shorter word such as “banner”, “products” or “text”." />
      )}
    </div>
  );
}

const TypeCard = ({ section, isUsedUp, onPick }: { section: SectionSchema; isUsedUp: boolean; onPick: () => void }) => (
  <button type="button" data-section-type={section.type} disabled={isUsedUp} onClick={onPick} className={PICK_CARD}>
    <SectionThumb type={section.type} className="border-b border-line" />
    <span className="block p-3">
      <span className="block text-[13px] font-semibold text-ink-900 group-enabled:group-hover:text-brand-700">{section.label}</span>
      <span className="mt-0.5 block text-xs leading-snug text-ink-500">{isUsedUp ? 'Already on this page. It can appear once.' : section.description}</span>
    </span>
  </button>
);
