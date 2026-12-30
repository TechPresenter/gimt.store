'use client';

import { useState } from 'react';
import { MediaImage } from '@/components/ui/media-image';
import { Modal } from '@/components/ui/overlay';
import { cn } from '@/lib/cn';
import type { ImageUrl } from '@/types/design';
import manifest from '../../../../../public/images/manifest.json';
import { CHECKER, Segmented } from './parts';

const GROUPS = { all: 'All', people: 'People', things: 'Things', icons: 'Small icons', brand: 'Logos' } as const;
type Group = keyof typeof GROUPS;
const FOLDERS: Record<string, Exclude<Group, 'all'>> = { hero: 'things', exam: 'things', promo: 'things', trio: 'things', strip: 'things', categories: 'things', footer: 'things', icons: 'icons', brand: 'brand', brands: 'brand', payments: 'brand' };
const PEOPLE = ['hero/student.webp', 'exam/student-thumbs-up.webp'];
const HIDDEN = /favicon|icon-|apple-touch|placeholder|og-default/;

/** Pictures that came with the design; those of the admin panel, the browser tab and e-mails are left out. */
const PICTURES = Object.entries(manifest as Record<string, { w: number; h: number }>).flatMap(([path, { w, h }]) => {
  const folder = path.slice(0, path.indexOf('/'));
  const group = PEOPLE.includes(path) ? 'people' : FOLDERS[folder];
  if (!group || HIDDEN.test(path)) return [];
  const name = path.slice(folder.length + 1).replace(/\.\w+$/, '').replaceAll('-', ' ');
  return [{ url: `/images/${path}`, name: name.charAt(0).toUpperCase() + name.slice(1), group, w, h }];
});

export const sizeOf = (url: ImageUrl): string | null => {
  const picture = PICTURES.find((item) => item.url === url);
  return picture ? `${picture.w} × ${picture.h} pixels` : null;
};

interface DesignedPicturesProps {
  open: boolean;
  onClose: () => void;
  value: ImageUrl | null;
  onPick: (url: ImageUrl) => void;
  /** Group shown first. */
  first?: Group;
}

export function DesignedPictures({ open, onClose, value, onPick, first = 'all' }: DesignedPicturesProps) {
  const [group, setGroup] = useState<Group>(first);
  return (
    <Modal open={open} onClose={onClose} title="Pictures of the design" description="They came with your shop and may be used everywhere in it." size="lg">
      <Segmented label="Kind of picture" value={group} onChange={setGroup} options={(Object.keys(GROUPS) as Group[]).map((key) => ({ value: key, label: GROUPS[key] }))} className="mb-4" />
      <ul className="grid min-h-80 grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] content-start gap-3">
        {PICTURES.filter((picture) => group === 'all' || picture.group === group).map((picture) => (
          <li key={picture.url} className="min-w-0">
            <button
              type="button"
              aria-pressed={picture.url === value}
              onClick={() => {
                onPick(picture.url);
                onClose();
              }}
              className={cn('relative block aspect-square w-full overflow-hidden rounded-xl border-2 transition-colors', picture.url === '/images/brand/logo-light.svg' ? 'bg-brand-950' : CHECKER, picture.url === value ? 'border-brand-600' : 'border-line hover:border-brand-400')}
            >
              <MediaImage src={picture.url} alt={picture.name} fill sizes="160px" className="object-contain p-2" />
            </button>
            <p className="mt-1 truncate text-xs text-ink-900">{picture.name}</p>
            <p className="text-xs text-ink-500">{picture.w} × {picture.h}</p>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
