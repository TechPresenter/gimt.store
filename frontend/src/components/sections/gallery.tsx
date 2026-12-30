'use client';

import { useState } from 'react';
import type { SectionSettings } from '@/types/design';
import { MediaImage } from '@/components/ui/media-image';
import { Modal } from '@/components/ui/overlay';
import { SmartLink } from '@/components/ui/smart-link';
import { cn } from '@/lib/cn';

type Picture = SectionSettings['gallery']['images'][number];

const COLUMNS = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-3 lg:grid-cols-4', 5: 'sm:grid-cols-3 lg:grid-cols-5' } as const;
const RATIOS = { square: 'aspect-square', landscape: 'aspect-[4/3]', portrait: 'aspect-[3/4]' } as const;

/** Pictures in a grid. A picture follows its link, or opens in large. */
export function GalleryGrid({ images, columns, ratio }: Omit<SectionSettings['gallery'], 'title' | 'subtitle' | 'icon'>) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<Picture | null>(null);
  const tile = cn('group relative block w-full overflow-hidden rounded-xl bg-soft', RATIOS[ratio]);
  return (
    <>
      <ul data-cols className={cn('grid grid-cols-2 gap-2.5 sm:gap-3', COLUMNS[columns])}>
        {images.map((picture) => {
          const content = <MediaImage src={picture.image} alt={picture.alt} fill sizes="(min-width: 1024px) 25vw, 50vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />;
          return (
            <li key={picture.id}>
              {picture.url ? (
                <SmartLink href={picture.url} className={tile}>
                  {content}
                </SmartLink>
              ) : (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  className={tile}
                  onClick={() => {
                    setShown(picture);
                    setOpen(true);
                  }}
                >
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <Modal open={open} onClose={() => setOpen(false)} title={shown?.alt || 'Picture'} size="xl">
        {shown && <MediaImage src={shown.image} alt={shown.alt} width={1280} height={960} sizes="(min-width: 1024px) 960px, 100vw" className="mx-auto h-auto max-h-[70vh] w-auto max-w-full rounded-xl object-contain" />}
      </Modal>
    </>
  );
}
