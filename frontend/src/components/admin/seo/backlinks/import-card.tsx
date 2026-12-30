'use client';

import { CircleCheck, FileUp } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ViewSwitch } from '@/components/admin/kit/view-switch';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FileDrop } from '@/components/ui/file-drop';
import { Select } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { cn } from '@/lib/cn';
import { ApiError, errorMessage } from '@/lib/api-client';
import { number, plural } from '@/lib/format';
import type { SeoBacklinkImport, SeoImportColumn } from '@/types/seo';
import { Outside } from '../../integrations/parts';
import { BASE } from './names';

type FileSource = 'google' | 'bing' | 'file';
type Columns = SeoBacklinkImport['columns'];

const SOURCES = [
  { value: 'google', label: 'Search Console' },
  { value: 'bing', label: 'Bing' },
  { value: 'file', label: 'Another tool' },
] as const satisfies { value: FileSource; label: string }[];

const DROP = 'Drop the file here. You see a preview before anything is saved.';
const STEPS: Record<FileSource, ReactNode[]> = {
  google: [
    <>
      Open <Outside href="https://search.google.com/search-console/links">Google Search Console</Outside> and choose the website of the shop.
    </>,
    <>In the menu on the left choose “Links”.</>,
    <>At the top right press “Export external links”, then “Latest links”.</>,
    <>Choose “Download CSV”. With Google Sheets, use “File, Download, Comma-separated values” there.</>,
    DROP,
  ],
  bing: [
    <>
      Open <Outside href="https://www.bing.com/webmasters/backlinks">Bing Webmaster Tools</Outside> and choose the website of the shop.
    </>,
    <>In the menu on the left choose “Backlinks”.</>,
    <>Open the list of pages and download it as a CSV file.</>,
    DROP,
  ],
  file: [
    <>Export the links from the tool as a CSV file.</>,
    <>Every line needs the full address of a page with a link. The page of the shop, the words of the link and the date are welcome.</>,
    <>A file may have up to 20,000 lines. Split longer ones.</>,
    DROP,
  ],
};

const COLUMNS: { name: SeoImportColumn; label: string; hint?: string }[] = [
  { name: 'url', label: 'Page with the link' },
  { name: 'target', label: 'Page of the shop' },
  { name: 'anchor', label: 'Words of the link' },
  { name: 'seen', label: 'Date', hint: 'Read when it is written like 2026-12-27.' },
];

interface ImportProps {
  isChecking: boolean;
  onChange: () => void;
}

/** Import of a list in three steps: where to get it, the file, and a preview before anything is saved. */
export function ImportCard(props: ImportProps) {
  const [source, setSource] = useState<FileSource>('google');
  return (
    <ChartCard title="Import a list" icon={<FileUp />} action={<ViewSwitch label="Where the list comes from" value={source} options={SOURCES} onChange={setSource} />}>
      <Import key={source} source={source} {...props} />
    </ChartCard>
  );
}

function Import({ source, isChecking, onChange }: ImportProps & { source: FileSource }) {
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState<SeoBacklinkImport | null>(null);
  /** Chosen by hand; null = as the server recognised them. */
  const [chosen, setChosen] = useState<Columns | null>(null);
  const [result, setResult] = useState<SeoBacklinkImport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'preview' | 'save' | null>(null);
  const file = files[0];

  function start(next: File[]) {
    setFiles(next);
    setPreview(null);
    setChosen(null);
    setResult(null);
    setError(null);
    if (next[0]) void send(next[0], null, 'preview');
  }

  async function send(from: File, columns: Columns | null, mode: 'preview' | 'save') {
    setBusy(mode);
    setError(null);
    // Columns chosen by hand replace all recognised ones, so every one that counts goes along.
    const named = Object.fromEntries(Object.entries(columns ?? {}).flatMap(([name, header]) => (header ? [[`columns[${name}]`, header]] : [])));
    try {
      const answer = await adminApi.upload<SeoBacklinkImport>(`/seo/backlinks/import${mode === 'preview' ? '?dry_run=1' : ''}`, { file: from, source, ...named });
      if (mode === 'preview') return setPreview(answer);
      setFiles([]);
      setPreview(null);
      setChosen(null);
      setResult(answer);
      onChange();
    } catch (cause) {
      const field = cause instanceof ApiError ? Object.values(cause.fields)[0] : undefined;
      setError(field ?? errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  function choose(name: SeoImportColumn, header: string) {
    if (!file || !preview) return;
    const columns = { ...preview.columns, ...chosen, [name]: header || null };
    // With nothing chosen the server recognises the columns again.
    const next = Object.values(columns).some(Boolean) ? columns : null;
    setChosen(next);
    void send(file, next, 'preview');
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
        <ol className="grid content-start gap-3 text-sm">
          {STEPS[source].map((step, i) => (
            <li key={i} className="flex gap-3">
              <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[13px] font-bold text-brand-700">
                {i + 1}
              </span>
              <span className="min-w-0 pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
        <div className="grid content-start gap-4">
          <FileDrop label="Choose the CSV or ZIP file" accept=".csv,.zip,text/csv" maxBytes={10 * 1024 ** 2} files={files} error={error} disabled={busy !== null} onChange={start} />
          {busy === 'preview' && !preview && (
            <p role="status" className="text-sm text-ink-600">
              The file is being read …
            </p>
          )}
          {result && <Done result={result} source={source} isChecking={isChecking} />}
        </div>
      </div>
      {file && preview && (
        <Preview preview={preview} columns={chosen ?? preview.columns} busy={busy} onChoose={choose} onCancel={() => start([])} onSave={() => void send(file, chosen, 'save')} />
      )}
    </div>
  );
}

const Done = ({ result: { added, known }, source, isChecking }: { result: SeoBacklinkImport; source: FileSource; isChecking: boolean }) => (
  <Alert tone="success" title={`${plural(added, 'link')} added`} action={<Button size="sm" href={`${BASE}/links?source=${source}`}>See the list</Button>}>
    {known > 0 && `${plural(known, 'link')} ${known === 1 ? 'was' : 'were'} on the list already. `}
    {isChecking && added > 0 && 'The new ones are checked one after the other.'}
  </Alert>
);

interface PreviewProps {
  preview: SeoBacklinkImport;
  columns: Columns;
  busy: 'preview' | 'save' | null;
  onChoose: (name: SeoImportColumn, header: string) => void;
  onCancel: () => void;
  onSave: () => void;
}

function Preview({ preview, columns, busy, onChoose, onCancel, onSave }: PreviewProps) {
  const { headers, sample, problem, rows, added, known, removed, full, refused, refused_count } = preview;
  const facts = [
    { label: 'Lines in the file', value: rows, isShown: !problem },
    { label: 'New links', value: added, isShown: !problem },
    { label: 'On the list already', value: known, isShown: !problem },
    { label: 'Deleted here earlier', value: removed, isShown: removed > 0 },
    { label: 'No room on the list', value: full, isShown: full > 0 },
    { label: 'Left out', value: refused_count, isShown: refused_count > 0 },
  ].filter(({ isShown }) => isShown);
  const found = COLUMNS.filter(({ name }) => columns[name] !== null);
  // While no column is chosen the file is shown as it is, so that somebody can see which one it has to be.
  const shown = found.length ? found.map(({ name, label }) => ({ key: name, header: label, from: columns[name] ?? '' })) : headers.map((header) => ({ key: header, header, from: header }));
  const table = shown.map(({ key, header, from }): AdminColumn<Record<string, string>> => ({ key, header, phone: key === 'url' ? 'title' : undefined, cell: (row) => <span className="break-all">{row[from] || '–'}</span> }));
  return (
    <section aria-label="Preview" aria-busy={busy === 'preview'} className={cn('grid gap-5 border-t border-line pt-5 transition-opacity', busy === 'preview' && 'opacity-60')}>
      <div aria-live="polite">
        {problem ? (
          <Alert tone="warning" title="The file cannot be imported like this">
            {problem}
          </Alert>
        ) : (
          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            {facts.map(({ label, value }) => (
              <div key={label} className="flex flex-col-reverse">
                <dt className="text-[13px] text-ink-600">{label}</dt>
                <dd className="text-[22px] leading-tight font-bold tracking-tight text-ink-950 tabular-nums">{number(value)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <fieldset disabled={busy !== null} className="min-w-0">
        <legend className="mb-3 text-sm font-semibold text-ink-950">Which column holds what?</legend>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map(({ name, label, hint }) => (
            <Field key={name} label={label} required={name === 'url'} hint={hint}>
              <Select value={columns[name] ?? ''} placeholder={name === 'url' ? 'Choose a column' : 'Not in this file'} options={headers.map((header) => ({ value: header, label: header }))} onChange={(e) => onChoose(name, e.target.value)} />
            </Field>
          ))}
        </div>
      </fieldset>
      {sample.length > 0 && (
        <div className="min-w-0">
          <h3 className="mb-2 font-body text-sm font-semibold text-ink-950">The first lines{found.length ? ', as they will be read' : ''}</h3>
          <div className="overflow-clip rounded-xl border border-line">
            <DataTable caption="The first lines of the file" rows={sample} columns={table} rowKey={(row) => sample.indexOf(row)} />
          </div>
        </div>
      )}
      {refused.length > 0 && (
        <details className="group text-sm">
          <summary className="cursor-pointer font-semibold text-brand-700">Why {plural(refused_count, 'line')} {refused_count === 1 ? 'is' : 'are'} left out</summary>
          <ul className="mt-2 grid gap-1.5 text-[13px]">
            {refused.map(({ line, text, message }) => (
              <li key={`${line}${text}`}>
                <b className="font-semibold text-ink-950">Line {number(line)}</b> {text && <span className="break-all">({text})</span>} {message}
              </li>
            ))}
            {refused_count > refused.length && <li>and {number(refused_count - refused.length)} more</li>}
          </ul>
        </details>
      )}
      {full > 0 && <Alert tone="warning">The list is full. Delete links you do not need, then import the file again.</Alert>}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="outline" disabled={busy !== null} onClick={onCancel}>
          Cancel
        </Button>
        <Button icon={<CircleCheck size={17} />} loading={busy === 'save'} disabled={busy !== null || !!problem || !(added || known)} onClick={onSave}>
          {added ? `Import ${plural(added, 'new link')}` : known ? `Update ${plural(known, 'link')}` : 'Nothing to import'}
        </Button>
      </div>
    </section>
  );
}
