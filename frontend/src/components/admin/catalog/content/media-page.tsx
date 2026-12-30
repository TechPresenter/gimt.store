'use client';

import { ExternalLink, ImageOff, Trash2, UploadCloud } from 'lucide-react';
import { useRef, useState } from 'react';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { MEDIA_FOLDERS, MEDIA_RESOURCES, useMediaUpload, type MediaFolder } from '@/components/admin/kit/media-library';
import { PageHeader } from '@/components/admin/kit/page-header';
import { ErrorState } from '@/components/admin/kit/states';
import { useToast } from '@/components/providers/toast';
import { Button, IconButton } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/input';
import { MediaImage } from '@/components/ui/media-image';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { cn } from '@/lib/cn';
import { date, fileSize, plural } from '@/lib/format';
import { mediaUrl } from '@/lib/media';
import type { MediaItem } from '@/types/admin';
import { useDelete } from '../record';

const folderLabel = (folder: MediaFolder) => folder.charAt(0).toUpperCase() + folder.slice(1);
const FOLDERS = MEDIA_FOLDERS.map((value) => ({ value, label: folderLabel(value) }));

export function MediaPage() {
  const list = useAdminList<MediaItem, unknown, 'folder'>('/media', { filters: ['folder'], defaults: { sort: 'newest' }, perPage: 36 });
  const folder = MEDIA_FOLDERS.find((name) => name === list.filters.folder) ?? ('misc' satisfies MediaFolder);
  const { upload, progress } = useMediaUpload(folder);
  const { can } = useAdmin();
  const editable = can(MEDIA_RESOURCES, 'edit');
  const toast = useToast();
  const remove = useDelete();
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function add(files: FileList | null) {
    if (!files?.length) return;
    const stored = await upload([...files]);
    if (input.current) input.current.value = '';
    if (!stored.length) return;
    toast.success(`${plural(stored.length, 'picture')} uploaded to ${folderLabel(folder)}`);
    list.reload();
  }

  async function onDelete(item: MediaItem) {
    if (await remove(`/media/${item.id}`, 'picture', item.original_name ?? item.path, 'The file is deleted from the server. A picture that is still in use cannot be deleted.')) list.reload();
  }

  return (
    <>
      <PageHeader
        title="Media"
        description={list.meta ? plural(list.meta.total, 'picture') : undefined}
        actions={
          editable && (
            <Button icon={<UploadCloud size={17} />} loading={!!progress} onClick={() => input.current?.click()}>
              {progress ? `Uploading ${Math.min(progress.done + 1, progress.total)} of ${progress.total}` : 'Upload pictures'}
            </Button>
          )
        }
      />
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden aria-label="Upload pictures" onChange={(e) => void add(e.target.files)} />
      <Card
        flush
        className={cn(over && 'outline-2 outline-offset-2 outline-brand-500 outline-dashed')}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(editable);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (editable) void add(e.dataTransfer.files);
        }}
      >
        <FilterBar list={list} search="Search by file name or description" filters={[{ name: 'folder', label: 'Folder', all: 'All folders', options: FOLDERS }]}>
          <Select aria-label="Order" value={list.sort} onChange={(e) => list.set({ sort: e.target.value })} options={[{ value: 'newest', label: 'Newest first' }, { value: 'name', label: 'By name' }, { value: 'size', label: 'Largest first' }]} className="w-40" />
        </FilterBar>
        {editable && <p className="px-4 pt-3 text-[13px] text-ink-500">New pictures go to the folder {folderLabel(folder)}. {!list.filters.folder && 'Choose another folder above first if you like. '}You can also drop them here: JPEG, PNG or WebP up to 8 MB.</p>}
        {list.error ? (
          <ErrorState message={list.error.message} onRetry={list.reload} />
        ) : list.rows && !list.rows.length ? (
          <EmptyState compact icon={<ImageOff />} title={list.activeCount ? 'No picture found' : 'No pictures yet'} text={list.activeCount ? 'Try another word or folder.' : 'Pictures you upload anywhere in the admin panel are kept here.'} action={list.activeCount > 0 && <Button variant="outline" onClick={list.reset}>Show all pictures</Button>} />
        ) : (
          <ul aria-label="Pictures" className={cn('grid grid-cols-2 gap-3 p-4 sm:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] sm:gap-4', list.loading && 'opacity-60')}>
            {!list.rows
              ? Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="aspect-square rounded-xl" />)
              : list.rows.map((item) => {
                  const name = item.original_name ?? item.path;
                  const url = mediaUrl(item.path);
                  return (
                    <li key={item.id} className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
                      <span className="relative block aspect-square bg-soft">
                        <MediaImage src={item.path} alt={item.alt ?? name} fill sizes="240px" className="object-contain p-1.5" />
                      </span>
                      <span className="flex flex-1 flex-col border-t border-line p-2.5">
                        <span title={name} className="truncate text-[13px] font-semibold text-ink-900">
                          {name}
                        </span>
                        <span className="text-xs text-ink-500">{[item.width && item.height && `${item.width} × ${item.height}`, fileSize(item.size_bytes)].filter(Boolean).join(' · ')}</span>
                        <span className="text-xs text-ink-500">{date(item.created_at)}</span>
                        <span className="mt-1.5 -mb-1 -ml-1.5 flex items-center">
                          <CopyButton text={item.path} label="Path" />
                          <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${name}`} title="Open" className="ml-auto flex size-8 items-center justify-center rounded-lg text-ink-600 hover:bg-brand-50 hover:text-brand-700">
                            <ExternalLink size={16} aria-hidden />
                          </a>
                          {editable && <IconButton size="sm" variant="danger" label={`Delete ${name}`} icon={<Trash2 size={16} />} onClick={() => void onDelete(item)} />}
                        </span>
                      </span>
                    </li>
                  );
                })}
          </ul>
        )}
        {list.meta && list.meta.total_pages > 1 && (
          <div className="border-t border-line p-4">
            <Pagination page={list.page} totalPages={list.meta.total_pages} onPage={list.setPage} />
          </div>
        )}
      </Card>
    </>
  );
}
