'use client';

import { ChevronDown, ImageIcon, Images, Search, X } from 'lucide-react';
import { useState } from 'react';
import { MediaLibrary } from '@/components/admin/kit/media-library';
import { IconButton } from '@/components/ui/button';
import { Icon, ICONS, IconOf } from '@/components/ui/icon';
import { cn } from '@/lib/cn';
import { mediaUrl } from '@/lib/media';
import type { IconRef } from '@/types/design';
import { useControls } from './context';
import { DesignedPictures } from './designed-pictures';
import { BOX, Flyout } from './parts';

export interface IconPickerProps {
  value: IconRef | null;
  onChange(value: IconRef | null): void;
  label: string;
  nullable?: boolean;
  disabled?: boolean;
}

const isPicture = (icon: IconRef) => icon.startsWith('/');
const nameOf = (icon: IconRef) => {
  const name = icon.replace(/^.*\/|\.\w+$/g, '').replace(/-[0-9a-f]{8,}$/, '').replaceAll('-', ' ');
  return name.charAt(0).toUpperCase() + name.slice(1);
};
const matches = (query: string) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return Object.entries(ICONS).filter(([name, [, tags]]) => words.every((word) => name.includes(word) || tags.includes(word))).map(([name]) => name);
};

/** One of the line icons of the shop, or a small picture. */
export function IconPicker({ value, onChange, label, nullable, disabled }: IconPickerProps) {
  const controls = useControls();
  const off = disabled ?? controls.disabled;
  const [dialog, setDialog] = useState<'library' | 'designed' | null>(null);
  return (
    <span className="flex items-center gap-1">
      <Flyout
        label={label}
        current={value ? nameOf(value) : 'none'}
        disabled={off}
        panelClass="w-80"
        triggerClass={cn(BOX, 'flex h-9 min-w-0 flex-1 items-center gap-2 px-2 text-left')}
        trigger={
          <>
            <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-700">{value ? <IconOf icon={value} size={isPicture(value) ? 22 : 16} /> : <ImageIcon size={15} className="opacity-45" />}</span>
            <span className={cn('min-w-0 flex-1 truncate', !value && 'text-ink-500')}>{value ? nameOf(value) : 'No icon'}</span>
            <ChevronDown size={15} aria-hidden className="shrink-0 text-ink-500" />
          </>
        }
      >
        {(close) => (
          <Panel
            value={value}
            onPick={(icon) => {
              onChange(icon);
              close();
            }}
            onPicture={(source) => {
              close();
              setDialog(source);
            }}
          />
        )}
      </Flyout>
      {nullable && value && !off && <IconButton size="sm" label={`${label}: remove icon`} icon={<X size={15} />} onClick={() => onChange(null)} />}
      <MediaLibrary open={dialog === 'library'} onClose={() => setDialog(null)} folder="misc" onPick={([item]) => item && onChange(mediaUrl(item.path))} />
      <DesignedPictures open={dialog === 'designed'} onClose={() => setDialog(null)} value={value} onPick={onChange} first="icons" />
    </span>
  );
}

function Panel({ value, onPick, onPicture }: { value: IconRef | null; onPick: (icon: IconRef) => void; onPicture: (source: 'library' | 'designed') => void }) {
  const [query, setQuery] = useState('');
  const found = matches(query);
  return (
    <>
      <div className="relative">
        <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-500" />
        <input autoFocus type="text" aria-label="Search icons" placeholder="Search: truck, exam, offer…" value={query} autoComplete="off" spellCheck={false} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && found[0] && onPick(found[0])} className={cn(BOX, 'h-9 w-full pr-2.5 pl-9')} />
      </div>
      {found.length > 0 ? (
        <ul aria-label="Icons" className="mt-2.5 grid h-56 grid-cols-7 content-start gap-1 overflow-y-auto overscroll-contain">
          {found.map((name) => (
            <li key={name}>
              <button
                type="button"
                title={nameOf(name)}
                aria-label={nameOf(name)}
                aria-pressed={name === value}
                ref={(el) => {
                  if (name === value && !query) el?.scrollIntoView({ block: 'nearest' });
                }}
                onClick={() => onPick(name)}
                className={cn('flex aspect-square w-full items-center justify-center rounded-lg transition-colors focus-visible:-outline-offset-2', name === value ? 'bg-brand-600 text-on-brand' : 'text-ink-900 hover:bg-brand-50 hover:text-brand-700')}
              >
                <Icon name={name} size={19} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status" className="flex h-56 items-center justify-center px-6 text-center text-[13px] text-ink-500">No icon for “{query}”. Try another word, or use a picture.</p>
      )}
      <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-line pt-2.5">
        <button type="button" onClick={() => onPicture('designed')} className={cn(BOX, 'flex h-9 items-center justify-center gap-1.5 font-medium hover:text-brand-700')}>
          <ImageIcon size={15} aria-hidden /> Coloured icons
        </button>
        <button type="button" onClick={() => onPicture('library')} className={cn(BOX, 'flex h-9 items-center justify-center gap-1.5 font-medium hover:text-brand-700')}>
          <Images size={15} aria-hidden /> My pictures
        </button>
      </div>
    </>
  );
}
