'use client';

import { ImagePlus, Images, Palette, Trash2, UploadCloud } from 'lucide-react';
import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { MediaLibrary, MEDIA_RESOURCES, useMediaUpload, type MediaFolder } from '@/components/admin/kit/media-library';
import { IconButton } from '@/components/ui/button';
import { MediaImage } from '@/components/ui/media-image';
import { Spinner } from '@/components/ui/spinner';
import { useAdmin } from '@/lib/admin/session';
import { cn } from '@/lib/cn';
import { mediaUrl } from '@/lib/media';
import type { ImageUrl } from '@/types/design';
import { useControls } from './context';
import { DesignedPictures, sizeOf } from './designed-pictures';
import { BOX, CHECKER } from './parts';

export interface ImageFieldProps {
  /** "/media/…" or "/images/…" */
  value: ImageUrl | null;
  onChange(value: ImageUrl | null): void;
  label: string;
  nullable?: boolean;
  /** Shown while it is empty. */
  emptyLabel?: string;
  /** Folder for new uploads. */
  folder?: MediaFolder;
  /** The picture fills its place, so show it cropped instead of whole. */
  cover?: boolean;
  disabled?: boolean;
}

const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files');

/** One picture: from the media library, the pictures of the design, or dropped onto the field. */
export function ImageField({ value, onChange, label, nullable, emptyLabel = 'Choose or drop a picture', folder = 'banners', cover, disabled }: ImageFieldProps) {
  const controls = useControls();
  const { can } = useAdmin();
  const off = disabled ?? controls.disabled;
  const [dialog, setDialog] = useState<'library' | 'designed' | null>(null);
  const [over, setOver] = useState(false);
  const [size, setSize] = useState<{ url: ImageUrl; text: string } | null>(null);
  const { upload, progress } = useMediaUpload(folder);
  const file = useRef<HTMLInputElement>(null);
  const mayUpload = !off && can(MEDIA_RESOURCES, 'edit');

  function take(item: { path: string; width: number | null; height: number | null } | undefined) {
    if (!item) return;
    const url = mediaUrl(item.path);
    if (item.width && item.height) setSize({ url, text: `${item.width} × ${item.height} pixels` });
    onChange(url);
  }
  async function add(files: FileList | null) {
    if (files?.length && mayUpload) take((await upload([...files].slice(0, 1)))[0]);
    if (file.current) file.current.value = '';
  }

  const details = value && (size?.url === value ? size.text : sizeOf(value));
  return (
    <div
      onDragOver={(e) => {
        if (!mayUpload || !hasFiles(e)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        setOver(false);
        void add(e.dataTransfer.files);
      }}
      className={cn('rounded-xl', over && 'outline-2 outline-offset-2 outline-brand-500 outline-dashed')}
    >
      <button
        type="button"
        aria-label={value ? `${label}: change picture` : `${label}: choose a picture`}
        disabled={off}
        onClick={() => setDialog('library')}
        className={cn('group relative flex h-28 w-full items-center justify-center overflow-hidden rounded-xl border transition-colors disabled:cursor-not-allowed', value ? cn('border-line enabled:hover:border-brand-400', !cover && CHECKER) : 'border-dashed border-brand-300 bg-brand-50/50 enabled:hover:border-brand-500 enabled:hover:bg-brand-50')}
      >
        {value ? (
          <MediaImage src={value} alt="" fill sizes="384px" className={cover ? 'object-cover' : 'object-contain p-2'} />
        ) : (
          <span className="flex flex-col items-center gap-1 px-4 text-center text-[13px] text-ink-500">
            <ImagePlus size={22} aria-hidden className="text-brand-600" />
            {off ? 'No picture' : emptyLabel}
          </span>
        )}
        {(over || progress) && (
          <span role="status" className="absolute inset-0 flex items-center justify-center gap-2 bg-surface/85 text-[13px] font-semibold text-brand-700">
            {progress ? <><Spinner /> Uploading…</> : <><UploadCloud size={18} aria-hidden /> Drop it here</>}
          </span>
        )}
      </button>
      {!off && (
        <div className="@container mt-1.5 flex items-center gap-1.5">
          {mayUpload && <PictureButton icon={<UploadCloud size={15} />} text="Upload" onClick={() => file.current?.click()} />}
          <PictureButton icon={<Images size={15} />} text="Library" onClick={() => setDialog('library')} />
          <PictureButton icon={<Palette size={15} />} text="Designs" title="Pictures that came with the shop" onClick={() => setDialog('designed')} />
          {nullable && value && <IconButton size="sm" variant="danger" label={`${label}: remove picture`} icon={<Trash2 size={15} />} onClick={() => onChange(null)} />}
        </div>
      )}
      {details && <p className="mt-1 text-xs text-ink-500">{details}</p>}
      {mayUpload && <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => void add(e.target.files)} />}
      <MediaLibrary open={dialog === 'library'} onClose={() => setDialog(null)} folder={folder} onPick={([item]) => take(item)} />
      <DesignedPictures open={dialog === 'designed'} onClose={() => setDialog(null)} value={value} onPick={onChange} />
    </div>
  );
}

const PictureButton = ({ icon, text, ...props }: { icon: ReactNode; text: string; title?: string; onClick: () => void }) => (
  <button type="button" {...props} className={cn(BOX, 'flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 px-1.5 text-[13px]! font-medium hover:text-brand-700')}>
    <span aria-hidden className="hidden shrink-0 text-ink-500 @min-[16rem]:block">{icon}</span>
    <span className="truncate">{text}</span>
  </button>
);
