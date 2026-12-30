'use client';

import { FileText, Trash2, UploadCloud } from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';
import { cn } from '@/lib/cn';
import { fileSize } from '@/lib/format';
import { IconButton } from './button';

interface FileDropProps {
  label: string;
  files: File[];
  onChange: (files: File[]) => void;
  /** Same syntax as <input accept>: ".pdf,.epub" or "image/*". */
  accept?: string;
  maxBytes?: number;
  multiple?: boolean;
  /** Error from the server. */
  error?: string | null;
  disabled?: boolean;
  className?: string;
}

const allowed = (file: File, accept: string) =>
  accept.split(',').some((raw) => {
    const rule = raw.trim().toLowerCase();
    if (rule.startsWith('.')) return file.name.toLowerCase().endsWith(rule);
    return rule.endsWith('/*') ? file.type.startsWith(rule.slice(0, -1)) : file.type === rule;
  });

/** Drop zone and file picker with type and size checks. Upload the files yourself with api.post(path, formData). */
export function FileDrop({ label, files, onChange, accept, maxBytes, multiple, error, disabled, className }: FileDropProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  function add(list: FileList | null) {
    const incoming = [...(list ?? [])].slice(0, multiple ? undefined : 1);
    const wrongType = incoming.find((f) => accept && !allowed(f, accept));
    const tooBig = incoming.find((f) => maxBytes && f.size > maxBytes);
    setProblem(wrongType ? `${wrongType.name} is not an accepted file type.` : tooBig && maxBytes ? `${tooBig.name} is larger than ${fileSize(maxBytes)}.` : null);
    const good = incoming.filter((f) => f !== wrongType && f !== tooBig && (!accept || allowed(f, accept)) && (!maxBytes || f.size <= maxBytes));
    if (good.length) onChange(multiple ? [...files, ...good] : good);
    if (input.current) input.current.value = '';
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    if (!disabled) add(e.dataTransfer.files);
  }

  const message = problem ?? error;
  return (
    <div className={className}>
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-5 py-7 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-brand-500',
          over ? 'border-brand-500 bg-brand-50' : message ? 'border-rose/50 bg-rose-soft/40' : 'border-brand-200 bg-soft hover:border-brand-400',
          disabled && 'pointer-events-none opacity-55',
        )}
      >
        <UploadCloud size={28} aria-hidden className="text-brand-600" />
        <span className="text-sm font-semibold text-ink-900">{label}</span>
        <span className="text-[13px] text-ink-500">
          Drop {multiple ? 'files' : 'a file'} here or click to choose
          {maxBytes ? ` · up to ${fileSize(maxBytes)}` : ''}
        </span>
        <input
          ref={input}
          id={id}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          aria-describedby={message ? `${id}-error` : undefined}
          onChange={(e) => add(e.target.files)}
          className="sr-only"
        />
      </label>
      {message && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-[13px] font-medium text-rose">
          {message}
        </p>
      )}
      {files.length > 0 && (
        <ul className="mt-3 space-y-2">
          {files.map((file, i) => (
            <li key={`${file.name}-${file.lastModified}-${i}`} className="flex items-center gap-3 rounded-lg border border-line bg-surface py-1.5 pr-1.5 pl-3">
              <FileText size={18} aria-hidden className="shrink-0 text-brand-600" />
              <span className="min-w-0 flex-1 truncate text-sm text-ink-900">{file.name}</span>
              <span className="shrink-0 text-xs text-ink-500">{fileSize(file.size)}</span>
              <IconButton size="sm" variant="danger" label={`Remove ${file.name}`} icon={<Trash2 size={16} />} onClick={() => onChange(files.filter((f) => f !== file))} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
