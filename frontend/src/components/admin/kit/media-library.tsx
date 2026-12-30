'use client';

import { CircleCheck, ImageOff, Search, UploadCloud } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input, Select } from '@/components/ui/input';
import { MediaImage } from '@/components/ui/media-image';
import { Modal } from '@/components/ui/overlay';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { fileSize } from '@/lib/format';
import type { MediaItem } from '@/types/admin';
import { ErrorState } from './states';

export const MEDIA_FOLDERS = ['products', 'categories', 'brands', 'authors', 'collections', 'banners', 'blog', 'pages', 'avatars', 'misc'] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number];
export const MEDIA_RESOURCES = ['products', 'cms', 'books', 'categories'] as const;

const MAX_BYTES = 8 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Uploads pictures one after another and reports each failure. Resolves to the stored ones. */
export function useMediaUpload(folder: MediaFolder) {
  const toast = useToast();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  async function upload(files: File[]): Promise<MediaItem[]> {
    const stored: MediaItem[] = [];
    setProgress({ done: 0, total: files.length });
    for (const [i, file] of files.entries()) {
      try {
        if (!TYPES.includes(file.type)) throw new TypeError(`${file.name} is not a JPEG, PNG or WebP picture.`);
        if (file.size > MAX_BYTES) throw new TypeError(`${file.name} is larger than 8 MB.`);
        stored.push(await adminApi.upload<MediaItem>('/media', { file, folder }));
      } catch (error) {
        toast.error(error instanceof TypeError ? error.message : `${file.name}: ${errorMessage(error)}`);
      }
      setProgress({ done: i + 1, total: files.length });
    }
    setProgress(null);
    return stored;
  }
  return { upload, progress };
}

interface MediaLibraryProps {
  open: boolean;
  onClose: () => void;
  onPick: (items: MediaItem[]) => void;
  /** Where new uploads go and which folder is shown first. */
  folder: MediaFolder;
  multiple?: boolean;
}

/** Dialog with every uploaded picture: search, filter by folder, upload, choose. */
export function MediaLibrary({ open, onClose, ...props }: MediaLibraryProps) {
  return (
    <Modal open={open} onClose={onClose} title={props.multiple ? 'Choose pictures' : 'Choose a picture'} size="xl">
      <Library {...props} onClose={onClose} />
    </Modal>
  );
}

function Library({ onPick, onClose, folder, multiple }: Omit<MediaLibraryProps, 'open'>) {
  const { can } = useAdmin();
  const list = useAdminList<MediaItem>('/media', { filters: ['folder'], defaults: { folder }, perPage: 24, local: true });
  const { upload, progress } = useMediaUpload(folder);
  const [picked, setPicked] = useState<MediaItem[]>([]);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mayUpload = can(MEDIA_RESOURCES, 'edit');

  function choose(items: MediaItem[]) {
    onPick(items);
    onClose();
  }

  async function add(files: FileList | null) {
    if (!files?.length) return;
    const stored = await upload([...files].slice(0, multiple ? undefined : 1));
    if (input.current) input.current.value = '';
    if (!stored.length) return;
    if (!multiple) return choose(stored);
    setPicked((current) => [...current, ...stored]);
    list.reload();
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    if (mayUpload) void add(e.dataTransfer.files);
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(mayUpload);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      // The dialog may sit inside a form that Enter in the search box would send.
      onKeyDown={(e) => e.key === 'Enter' && e.target instanceof HTMLInputElement && e.preventDefault()}
      className={cn('rounded-xl', over && 'outline-2 outline-offset-4 outline-brand-500 outline-dashed')}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <Input type="search" aria-label="Search pictures" placeholder="Search by file name or description" value={list.search} onChange={(e) => list.setSearch(e.target.value)} leading={<Search size={17} />} className="min-w-0 flex-1 basis-56" />
        <Select aria-label="Folder" value={list.filters.folder} placeholder="All folders" options={MEDIA_FOLDERS.map((name) => ({ value: name, label: name[0]?.toUpperCase() + name.slice(1) }))} onChange={(e) => list.set({ folder: e.target.value })} className="w-40" />
        {mayUpload && (
          <Button icon={<UploadCloud size={17} />} loading={!!progress} onClick={() => input.current?.click()}>
            {progress ? `Uploading ${Math.min(progress.done + 1, progress.total)} of ${progress.total}` : 'Upload'}
          </Button>
        )}
        <input ref={input} type="file" accept={TYPES.join(',')} multiple={multiple} hidden onChange={(e) => void add(e.target.files)} />
      </div>
      {mayUpload && <p className="mt-2 text-[13px] text-ink-500">JPEG, PNG or WebP up to 8 MB. You can also drop pictures here.</p>}

      <div className="mt-4 min-h-72">
        {list.error ? (
          <ErrorState compact message={list.error.message} onRetry={list.reload} />
        ) : list.rows && !list.rows.length ? (
          <EmptyState compact icon={<ImageOff />} title="No pictures found" text={mayUpload ? 'Upload one, or look in all folders.' : 'Look in all folders.'} action={list.filters.folder && <Button variant="outline" onClick={() => list.set({ folder: '' })}>Show all folders</Button>} />
        ) : (
          <ul aria-label="Pictures" className={cn('grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3', list.loading && 'opacity-60')}>
            {!list.rows
              ? Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="aspect-square rounded-xl" />)
              : list.rows.map((item) => {
                  const on = picked.some((other) => other.id === item.id);
                  const name = item.alt ?? item.original_name ?? item.path;
                  return (
                    <li key={item.id} className="min-w-0">
                      <button
                        type="button"
                        aria-pressed={multiple ? on : undefined}
                        onClick={() => (multiple ? setPicked(on ? picked.filter((other) => other.id !== item.id) : [...picked, item]) : choose([item]))}
                        className={cn('relative block aspect-square w-full overflow-hidden rounded-xl border-2 bg-soft transition-colors', on ? 'border-brand-600' : 'border-line hover:border-brand-400')}
                      >
                        <MediaImage src={item.path} alt={name} fill sizes="160px" className="object-contain p-1" />
                        {on && <CircleCheck size={24} aria-hidden className="absolute top-1.5 right-1.5 rounded-full bg-surface text-brand-600" />}
                      </button>
                      <p title={name} className="mt-1 truncate text-xs text-ink-900">{item.original_name ?? item.path}</p>
                      <p className="text-xs text-ink-500">{[item.width && item.height && `${item.width}×${item.height}`, fileSize(item.size_bytes)].filter(Boolean).join(' · ')}</p>
                    </li>
                  );
                })}
          </ul>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {list.meta && <Pagination page={list.page} totalPages={list.meta.total_pages} onPage={list.setPage} />}
        {multiple && (
          <Button className="ml-auto" disabled={!picked.length} onClick={() => choose(picked)}>
            {picked.length ? `Add ${picked.length} ${picked.length === 1 ? 'picture' : 'pictures'}` : 'Add pictures'}
          </Button>
        )}
      </div>
    </div>
  );
}
