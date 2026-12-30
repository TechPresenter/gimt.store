'use client';

import { ExternalLink, FileSearch, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { Loaded } from '@/components/admin/kit/states';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { timeAgo } from '@/lib/admin/dates';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { ApiError, errorMessage } from '@/lib/api-client';
import { dateTime, number, plural } from '@/lib/format';
import type { SeoInspection, SeoSentSitemap } from '@/types/seo';
import { Facts } from '../../ops/shared';
import { readable, useCanEditSeo } from '../shared';

const VERDICTS: Record<string, { tone: 'mint' | 'amber' | 'rose' | 'gray'; label: string }> = {
  PASS: { tone: 'mint', label: 'In Google’s index' },
  PARTIAL: { tone: 'amber', label: 'In the index with problems' },
  FAIL: { tone: 'rose', label: 'Not in the index, because of a problem' },
  NEUTRAL: { tone: 'gray', label: 'Not in the index' },
};
/** Google's words for robots, indexing and fetch in plain English. Good states are not worth a line. */
const TROUBLE: Record<string, string> = {
  DISALLOWED: 'robots.txt does not allow Google to read it',
  BLOCKED_BY_META_TAG: 'the page asks not to be shown (noindex)',
  BLOCKED_BY_HTTP_HEADER: 'the server asks not to show it (noindex header)',
  BLOCKED_BY_ROBOTS_TXT: 'robots.txt does not allow Google to read it',
  SOFT_404: 'Google takes it for an empty page',
  BLOCKED_ROBOTS_TXT: 'robots.txt does not allow Google to read it',
  NOT_FOUND: 'the page was not found (404)',
  ACCESS_DENIED: 'the page needs a login',
  ACCESS_FORBIDDEN: 'the server refused Google (403)',
  SERVER_ERROR: 'the server answered with an error',
  REDIRECT_ERROR: 'the redirect does not work',
  BLOCKED_4XX: 'the server refused Google',
  INTERNAL_CRAWL_ERROR: 'Google had a problem of its own',
  INVALID_URL: 'the address is not valid',
};

export const IndexView = () => (
  <div className="grid items-start gap-4 xl:grid-cols-2">
    <Inspect />
    <Sitemaps />
  </div>
);

function Inspect() {
  const canEdit = useCanEditSeo();
  const [path, setPath] = useState('/');
  const [result, setResult] = useState<SeoInspection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function ask(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setResult(await adminApi.post<SeoInspection>('/seo/search/inspect', { path: path.trim() }));
    } catch (cause) {
      setResult(null);
      setError((cause instanceof ApiError && cause.fields.path) || errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Is this page in Google?" icon={<FileSearch size={20} />} />
      {canEdit ? (
        <form onSubmit={(e) => void ask(e)} noValidate className="flex items-end gap-2.5">
          <Field label="Address" className="flex-1">
            <Input value={path} maxLength={400} placeholder="/product/…" onChange={(e) => setPath(e.target.value)} />
          </Field>
          <Button type="submit" loading={busy} disabled={!path.trim()}>
            Ask Google
          </Button>
        </form>
      ) : (
        <p className="text-sm">Your role can look at the results, but not ask Google.</p>
      )}
      <div aria-live="polite" className="mt-4">
        {error && <Alert tone="error">{error}</Alert>}
        {result && <Inspection result={result} />}
      </div>
    </Card>
  );
}

function Inspection({ result }: { result: SeoInspection }) {
  const verdict = VERDICTS[result.verdict] ?? { tone: 'gray' as const, label: 'Google gives no answer' };
  const troubles = [...new Set([result.robots, result.indexing, result.fetch].map((state) => TROUBLE[state]).filter(Boolean))];
  const isOther = result.google_canonical && result.own_canonical && result.google_canonical !== result.own_canonical;
  return (
    <div className="grid gap-3.5 border-t border-line pt-4">
      <TonePill tone={verdict.tone} className="justify-self-start">
        {verdict.label}
      </TonePill>
      {troubles.length > 0 && <Alert tone="warning">The reason: {troubles.join('; ')}.</Alert>}
      {isOther && <Alert tone="warning">Google shows another address instead of this one, because it finds both pages alike.</Alert>}
      <Facts
        rows={[
          ['Page', readable(result.url)],
          ['Google says', result.coverage],
          ['Last visit of Google', result.crawled_at && dateTime(result.crawled_at)],
          ['Main address for Google', result.google_canonical && readable(result.google_canonical)],
          ['Extras in the result', result.rich && (result.rich.types.length ? `${result.rich.types.join(', ')}${result.rich.verdict === 'PASS' ? '' : ' (with problems)'}` : 'none')],
          ['Found in the sitemap', result.sitemaps.length ? 'yes' : 'no'],
          ['Found through', result.referrers.slice(0, 3).map(readable).join(', ')],
        ]}
      />
      {result.link && (
        <a href={result.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 justify-self-start text-sm font-semibold text-brand-700 hover:underline">
          Open in Search Console, for example to ask for a new visit <ExternalLink size={14} aria-hidden />
        </a>
      )}
    </div>
  );
}

const COLUMNS: AdminColumn<SeoSentSitemap>[] = [
  { key: 'path', header: 'File', phone: 'title', cell: ({ path }) => <span className="font-semibold break-all text-ink-900">{path}</span> },
  { key: 'read', header: 'Read by Google', cell: ({ read_at }) => (read_at ? timeAgo(read_at) : 'not yet') },
  { key: 'urls', header: 'Pages', align: 'right', cell: ({ urls }) => number(urls) },
  {
    key: 'state',
    header: 'State',
    phone: 'aside',
    cell: ({ is_pending, errors, warnings }) => (is_pending ? <TonePill tone="blue">Waiting</TonePill> : errors ? <TonePill tone="rose">{plural(errors, 'error')}</TonePill> : warnings ? <TonePill tone="amber">{plural(warnings, 'warning')}</TonePill> : <TonePill tone="mint">Fine</TonePill>),
  },
];

function Sitemaps() {
  const canEdit = useCanEditSeo();
  const toast = useToast();
  const sitemaps = useAdminData<SeoSentSitemap[], { own: string }>('/seo/search/sitemaps');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    try {
      sitemaps.setData(await adminApi.post<SeoSentSitemap[]>('/seo/search/sitemaps'));
      toast.success('Sitemap sent to Google');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card flush>
      <CardHeader
        className="mb-0! flex-wrap p-4 sm:p-5"
        title="Sitemaps at Google"
        action={
          canEdit && (
            <Button size="sm" icon={<Send size={15} />} loading={busy} onClick={() => void submit()}>
              Send the sitemap
            </Button>
          )
        }
      />
      <Loaded of={sitemaps}>
        {(rows) => (
          <DataTable caption="Sitemaps at Google" rows={rows} columns={COLUMNS} rowKey={(row) => row.path} empty={<EmptyState compact icon={<Send />} title="Google has no sitemap yet" text={sitemaps.meta ? `Send ${sitemaps.meta.own}, so that new pages are found sooner.` : undefined} />} />
        )}
      </Loaded>
    </Card>
  );
}
