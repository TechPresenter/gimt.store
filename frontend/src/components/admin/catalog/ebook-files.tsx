'use client';

import { FileText, Trash2, UploadCloud } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Button, IconButton } from '@/components/ui/button';
import { Switch } from '@/components/ui/choice';
import { Field } from '@/components/ui/field';
import { FileDrop } from '@/components/ui/file-drop';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { ApiError, errorMessage } from '@/lib/api-client';
import { fileSize, plural } from '@/lib/format';
import type { DigitalFile } from '@/types/admin';

const MAX_BYTES = 100 * 1024 * 1024;

export const formatOf = (file: Pick<DigitalFile, 'mime'>) => (file.mime.includes('epub') ? 'EPUB' : file.mime.includes('zip') ? 'ZIP' : 'PDF');

/** Changes that take effect at once, each with its message. */
export function useEbookActions(onChange: (file: DigitalFile | null, id: number) => void) {
  const toast = useToast();
  const confirm = useConfirm();
  return {
    async update(file: DigitalFile, change: Partial<Pick<DigitalFile, 'title' | 'is_sample' | 'is_active'>>, message: string) {
      try {
        onChange(await adminApi.patch<DigitalFile>(`/ebooks/files/${file.id}`, change), file.id);
        toast.success(message);
      } catch (error) {
        toast.error(errorMessage(error));
      }
    },
    async remove(file: DigitalFile) {
      const done = await confirm({
        title: `Delete “${file.title}”?`,
        text: `The file ${file.original_name} is deleted from the server. This cannot be undone.`,
        confirmLabel: 'Delete file',
        danger: true,
        run: () => adminApi.del(`/ebooks/files/${file.id}`),
      });
      if (!done) return;
      onChange(null, file.id);
      toast.success('File deleted');
    },
  };
}

interface EbookUploadProps {
  productId: number | null;
  onUploaded: (file: DigitalFile) => void;
  /** Product picker of the e-book page. */
  children?: (error: string | undefined) => ReactNode;
}

/** Chooses a file, names it and sends it with a progress bar. Not a <form>, so it can sit inside one. */
export function EbookUpload({ productId, onUploaded, children }: EbookUploadProps) {
  const toast = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [title, setTitle] = useState('');
  const [isSample, setIsSample] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const file = files[0];

  async function upload() {
    const problems = { ...(!productId && { product_id: 'Choose the e-book this file belongs to.' }), ...(!file && { file: 'Choose a file.' }) };
    setErrors(problems);
    if (Object.keys(problems).length) return;
    setProgress(0);
    try {
      const stored = await adminApi.upload<DigitalFile>('/ebooks/files', { file, product_id: productId, title: title.trim() || (isSample ? 'Free sample' : 'Complete e-book'), is_sample: isSample }, setProgress);
      toast.success(`${stored.original_name} uploaded`);
      setFiles([]);
      setTitle('');
      setIsSample(false);
      onUploaded(stored);
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fields).length) setErrors(error.fields);
      else toast.error(errorMessage(error));
    } finally {
      setProgress(null);
    }
  }

  const busy = progress !== null;
  return (
    <div className="grid gap-4">
      {children?.(errors.product_id)}
      <FileDrop label="PDF, EPUB or ZIP" accept=".pdf,.epub,.zip" maxBytes={MAX_BYTES} files={files} onChange={setFiles} error={errors.file} disabled={busy} />
      <Field label="Title" hint="Customers see it in their library." error={errors.title}>
        <Input value={title} maxLength={200} disabled={busy} placeholder={isSample ? 'Free sample' : 'Complete e-book'} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} />
      </Field>
      <Switch label="Free sample" hint="Anyone can open it on the product page. Only the other files are for buyers." checked={isSample} onChange={setIsSample} disabled={busy} />
      {busy && (
        <div>
          <progress value={progress} max={100} aria-label="Upload" className="h-2 w-full overflow-hidden rounded-full accent-brand-600" />
          <p role="status" className="mt-1 text-[13px] text-ink-500">
            {progress < 100 ? `${progress}% uploaded. Please keep this page open.` : 'Checking the file…'}
          </p>
        </div>
      )}
      <Button icon={<UploadCloud size={17} />} loading={busy} onClick={() => void upload()} className="justify-self-start">
        Upload file
      </Button>
    </div>
  );
}

interface EbookFileListProps {
  files: DigitalFile[];
  onChange: (files: DigitalFile[]) => void;
  disabled?: boolean;
}

/** Files of one product: rename, mark as sample, switch off, delete. */
export function EbookFileList({ files, onChange, disabled }: EbookFileListProps) {
  const { update, remove } = useEbookActions((changed, id) => onChange(files.flatMap((file) => (file.id === id ? (changed ?? []) : file))));
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {files.map((file) => (
        <li key={file.id} className="grid gap-x-4 gap-y-3 p-3.5 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="flex min-w-0 items-start gap-3">
            <FileText size={20} aria-hidden className="mt-2.5 shrink-0 text-brand-600" />
            <div className="min-w-0 flex-1">
              <FileTitle key={file.title} file={file} disabled={disabled} onSave={(title) => update(file, { title }, 'Title saved')} />
              <p className="mt-1 text-xs break-all text-ink-500">
                {formatOf(file)} · {fileSize(file.size_bytes)} · {file.original_name} · {plural(file.download_count, 'download')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 max-sm:pl-8">
            <Switch label="Sample" checked={file.is_sample} disabled={disabled} onChange={(is_sample) => void update(file, { is_sample }, is_sample ? 'Visitors can open this file now' : 'Only buyers get this file now')} />
            <Switch label="Active" checked={file.is_active} disabled={disabled} onChange={(is_active) => void update(file, { is_active }, is_active ? 'File is available' : 'File is hidden')} />
            {!disabled && <IconButton size="sm" variant="danger" label={`Delete ${file.title}`} icon={<Trash2 size={16} />} onClick={() => void remove(file)} />}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Saves on Enter or when the box loses focus. */
export function FileTitle({ file, onSave, disabled }: { file: DigitalFile; onSave: (title: string) => Promise<void>; disabled?: boolean }) {
  const [title, setTitle] = useState(file.title);
  const save = () => (title.trim() && title.trim() !== file.title ? void onSave(title.trim()) : setTitle(file.title));
  if (disabled) return <p className="font-medium text-ink-900">{file.title}</p>;
  return (
    <Input
      aria-label={`Title of ${file.original_name}`}
      value={title}
      maxLength={200}
      onChange={(e) => setTitle(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}

export const SamplePill = ({ file }: { file: Pick<DigitalFile, 'is_sample'> }) => (file.is_sample ? <TonePill tone="blue">Free sample</TonePill> : <TonePill tone="brand">For buyers</TonePill>);
