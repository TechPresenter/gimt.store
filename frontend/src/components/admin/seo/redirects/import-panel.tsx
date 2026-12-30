'use client';

import { useState } from 'react';
import { SlideOver } from '@/components/admin/kit/slide-over';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FileDrop } from '@/components/ui/file-drop';
import { adminApi } from '@/lib/admin/api';
import { errorMessage } from '@/lib/api-client';
import { plural } from '@/lib/format';
import type { SeoRedirectImport } from '@/types/seo';

const SHOWN_ERRORS = 20;

/** Every file is tried out first: nothing is saved before the result was seen. */
export function ImportPanel({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [result, setResult] = useState<SeoRedirectImport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = files[0];
  const useful = result ? result.added + result.changed : 0;

  async function send(chosen: File, isTest: boolean) {
    setBusy(true);
    setError(null);
    try {
      const answer = await adminApi.upload<SeoRedirectImport>(`/seo/redirects/import${isTest ? '?dry_run=1' : ''}`, { file: chosen });
      if (isTest) return setResult(answer);
      toast.success(`${plural(answer.added, 'redirect')} added, ${answer.changed} changed`);
      onDone();
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SlideOver
      open
      onClose={onClose}
      title="Import redirects"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!file || !useful} loading={busy} onClick={() => file && void send(file, false)}>
            {useful ? `Import ${plural(useful, 'redirect')}` : 'Import'}
          </Button>
        </div>
      }
    >
      <div className="grid gap-4 text-sm">
        <p>A CSV file with the columns from_path (old address), to_path (new address) and, if you like, code (301, 302, 307 or 308). A file from “Export CSV” fits as it is.</p>
        <pre className="rounded-xl border border-line bg-soft p-3 text-[13px] whitespace-pre-wrap wrap-anywhere text-ink-900">{'from_path,to_path,code\n/old-page,/category/books-textbooks,301'}</pre>
        <FileDrop
          label="Choose a CSV file"
          accept=".csv,text/csv"
          maxBytes={2_000_000}
          files={files}
          error={error}
          disabled={busy}
          onChange={(next) => {
            setFiles(next);
            setResult(null);
            setError(null);
            if (next[0]) void send(next[0], true);
          }}
        />
        <div aria-live="polite" className="grid gap-4">
          {result && (
            <Alert tone={useful ? 'success' : 'info'} title={useful ? 'This will happen' : 'Nothing to import'}>
              {plural(result.added, 'new redirect')}, {result.changed} changed, {result.unchanged} already there.
            </Alert>
          )}
          {!!result?.errors.length && (
            <Alert tone="warning" title={`${plural(result.errors.length, 'line')} left out`}>
              <ul className="mt-1 grid gap-1">
                {result.errors.slice(0, SHOWN_ERRORS).map(({ line, message }) => (
                  <li key={line}>
                    Line {line}: {message}
                  </li>
                ))}
                {result.errors.length > SHOWN_ERRORS && <li>and {result.errors.length - SHOWN_ERRORS} more</li>}
              </ul>
            </Alert>
          )}
        </div>
      </div>
    </SlideOver>
  );
}
