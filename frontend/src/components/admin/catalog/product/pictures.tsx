'use client';

import { Images, Star, Trash2, UploadCloud } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MediaLibrary, useMediaUpload } from '@/components/admin/kit/media-library';
import { SortableList } from '@/components/admin/kit/sortable-list';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button, IconButton } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';

interface Picture {
  path: string;
  alt: string | null;
}

interface PicturesProps {
  value: Picture[];
  onChange(value: Picture[]): void;
  disabled?: boolean;
}

const MAX = 12;

/** Pictures of a product as tiles. The first one is the cover on cards and in search. */
export function Pictures({ value, onChange, disabled }: PicturesProps) {
  const [library, setLibrary] = useState(false);
  const [over, setOver] = useState(false);
  const { upload, progress } = useMediaUpload('products');
  const input = useRef<HTMLInputElement>(null);
  const room = MAX - value.length;

  // An upload takes a while, and pictures can be moved, described or removed meanwhile.
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  });
  const add = (items: Picture[]) => onChange([...latest.current, ...items.filter((item) => !latest.current.some((picture) => picture.path === item.path))].slice(0, MAX));

  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const stored = await upload([...list].slice(0, room));
    if (input.current) input.current.value = '';
    add(stored.map(({ path, alt }) => ({ path, alt })));
  }

  return (
    <div
      onDragOver={(e) => {
        if (disabled || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false);
        if (disabled || !e.dataTransfer.files.length) return;
        e.preventDefault();
        void addFiles(e.dataTransfer.files);
      }}
      className={cn('rounded-xl', over && 'outline-2 outline-offset-4 outline-brand-500 outline-dashed')}
    >
      {value.length > 0 && (
        <SortableList label="Pictures" items={value} itemKey={(picture) => picture.path} itemLabel={(picture) => picture.alt || 'picture'} onChange={onChange} disabled={disabled} className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4" itemClass="min-w-0 rounded-xl border border-line bg-surface p-2">
          {(picture, index, handle) => (
            <>
              <span className="relative block aspect-square overflow-hidden rounded-lg bg-white">
                <MediaImage src={picture.path} alt="" fill sizes="220px" className="object-contain" />
                {index === 0 && (
                  <TonePill tone="brand" className="absolute top-1.5 left-1.5">
                    Cover
                  </TonePill>
                )}
              </span>
              <Input aria-label={`Description of picture ${index + 1}`} placeholder="Describe it" maxLength={200} value={picture.alt ?? ''} disabled={disabled} onChange={(e) => onChange(value.map((other, i) => (i === index ? { ...other, alt: e.target.value || null } : other)))} className="mt-2" />
              {!disabled && (
                <span className="mt-1.5 flex flex-wrap items-center">
                  {handle}
                  {index > 0 && <IconButton size="sm" label={`Use picture ${index + 1} as the cover`} icon={<Star size={16} />} onClick={() => onChange([picture, ...value.filter((other) => other !== picture)])} />}
                  <IconButton size="sm" variant="danger" className="ml-auto" label={`Remove picture ${index + 1}`} icon={<Trash2 size={16} />} onClick={() => onChange(value.filter((other) => other !== picture))} />
                </span>
              )}
            </>
          )}
        </SortableList>
      )}

      {!disabled && room > 0 && (
        <div className={cn('flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-brand-200 bg-soft px-4 text-center', value.length ? 'py-4' : 'py-8')}>
          <div className="flex flex-wrap justify-center gap-2.5">
            <Button size="sm" icon={<UploadCloud size={16} />} loading={!!progress} onClick={() => input.current?.click()}>
              {progress ? `Uploading ${Math.min(progress.done + 1, progress.total)} of ${progress.total}` : 'Upload pictures'}
            </Button>
            <Button size="sm" variant="outline" icon={<Images size={16} />} onClick={() => setLibrary(true)}>
              Choose from media
            </Button>
          </div>
          <p className="text-[13px] text-ink-500">Or drop pictures here. Square pictures on white, 800 × 800 or larger, look best. JPEG, PNG or WebP up to 8 MB.</p>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden aria-label="Upload pictures" onChange={(e) => void addFiles(e.target.files)} />
        </div>
      )}
      <MediaLibrary open={library} onClose={() => setLibrary(false)} folder="products" multiple onPick={(items) => add(items.map(({ path, alt }) => ({ path, alt })))} />
    </div>
  );
}
