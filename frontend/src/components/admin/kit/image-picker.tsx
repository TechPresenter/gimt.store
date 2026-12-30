'use client';

import { ImagePlus, Images, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button, IconButton } from '@/components/ui/button';
import { useFieldProps } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { MediaImage } from '@/components/ui/media-image';
import { cn } from '@/lib/cn';
import { MediaLibrary, type MediaFolder } from './media-library';
import { SortableList } from './sortable-list';

interface ImagePickerProps {
  /** Media path or /images/… path. */
  value: string | null;
  onChange(value: string | null): void;
  /** Folder for new uploads. */
  folder: MediaFolder;
  /** Shape of the preview, e.g. "aspect-video". Square by default. */
  aspect?: string;
  disabled?: boolean;
  className?: string;
}

/** One picture from the media library or a new upload. */
export function ImagePicker({ value, onChange, folder, aspect = 'aspect-square', disabled, className }: ImagePickerProps) {
  const [open, setOpen] = useState(false);
  const field = useFieldProps({});
  return (
    <div className={cn('max-w-64', className)}>
      <button type="button" id={field.id} aria-describedby={field['aria-describedby']} disabled={disabled} onClick={() => setOpen(true)} className={cn('group relative flex w-full flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border-2 text-center transition-colors disabled:opacity-60', aspect, value ? 'border-line bg-surface hover:border-brand-400' : 'border-dashed border-brand-200 bg-soft hover:border-brand-400')}>
        {value ? (
          <>
            <MediaImage src={value} alt="" fill sizes="256px" className="object-contain p-1.5" />
            <span className="sr-only">Change picture</span>
          </>
        ) : (
          <>
            <ImagePlus size={26} aria-hidden className="text-brand-600" />
            <span className="px-2 text-sm font-semibold text-ink-900">Choose picture</span>
          </>
        )}
      </button>
      {value && !disabled && (
        <div className="mt-2 flex gap-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={() => setOpen(true)}>
            Change
          </Button>
          <IconButton size="sm" variant="danger" label="Remove picture" icon={<Trash2 size={16} />} onClick={() => onChange(null)} />
        </div>
      )}
      <MediaLibrary open={open} onClose={() => setOpen(false)} folder={folder} onPick={([item]) => item && onChange(item.path)} />
    </div>
  );
}

type Picture = { path: string; alt: string | null };
interface ImagesPickerProps {
  value: Picture[];
  onChange(value: Picture[]): void;
  folder: MediaFolder;
  max?: number;
  disabled?: boolean;
}

/** Several pictures in order, each with a description for screen readers and search engines. */
export function ImagesPicker({ value, onChange, folder, max = 12, disabled }: ImagesPickerProps) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      {value.length > 0 && (
        <SortableList label="Pictures" items={value} itemKey={(image) => image.path} itemLabel={(image) => image.alt || 'picture'} onChange={onChange} disabled={disabled} className="mb-3 space-y-2" itemClass="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-line bg-surface p-2">
          {(image, index, handle) => (
            <>
              <MediaImage src={image.path} alt="" width={64} height={64} className="size-16 shrink-0 rounded-lg border border-line bg-white object-contain" />
              <Input aria-label={`Description of picture ${index + 1}`} placeholder="Describe it" value={image.alt ?? ''} disabled={disabled} onChange={(e) => onChange(value.map((other) => (other.path === image.path ? { ...other, alt: e.target.value || null } : other)))} className="min-w-0 flex-1 basis-40" />
              <span className="ml-auto flex">
                {handle}
                {!disabled && <IconButton size="sm" variant="danger" label={`Remove picture ${index + 1}`} icon={<Trash2 size={16} />} onClick={() => onChange(value.filter((other) => other.path !== image.path))} />}
              </span>
            </>
          )}
        </SortableList>
      )}
      {!disabled && value.length < max && (
        <Button variant="outline" icon={<Images size={17} />} onClick={() => setOpen(true)}>
          Add pictures
        </Button>
      )}
      <MediaLibrary
        open={open}
        onClose={() => setOpen(false)}
        folder={folder}
        multiple
        onPick={(items) => onChange([...value, ...items.filter((item) => !value.some((image) => image.path === item.path)).map((item) => ({ path: item.path, alt: item.alt }))].slice(0, max))}
      />
    </div>
  );
}
