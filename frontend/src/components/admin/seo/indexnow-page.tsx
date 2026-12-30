'use client';

import { CircleCheck, CircleX, Clock, Send } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { FilterBar, FilterTabs } from '@/components/admin/kit/filter-bar';
import { PageHeader } from '@/components/admin/kit/page-header';
import { StatCard, StatRow } from '@/components/admin/kit/stat-card';
import { TonePill } from '@/components/admin/kit/status-pill';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { adminApi } from '@/lib/admin/api';
import { useAdmin } from '@/lib/admin/session';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { ApiError, errorMessage } from '@/lib/api-client';
import { dateTime, number, plural } from '@/lib/format';
import type { SeoIndexNowEntry, SeoIndexNowMeta } from '@/types/seo';
import { readable, useCanEditSeo } from './shared';

const STATUS = {
  sent: { tone: 'mint', label: 'Sent' },
  queued: { tone: 'blue', label: 'Waiting' },
  failed: { tone: 'rose', label: 'Failed' },
  skipped: { tone: 'gray', label: 'Left out' },
} as const;

const COLUMNS: AdminColumn<SeoIndexNowEntry>[] = [
  { key: 'url', header: 'Page', phone: 'title', cell: (row) => <span className="font-medium break-all text-ink-900">{readable(row.url)}</span> },
  { key: 'date', header: 'Added', cell: (row) => <span className="whitespace-nowrap">{dateTime(row.created_at)}</span> },
  {
    key: 'status',
    header: 'Result',
    phone: 'aside',
    cell: ({ status, message }) => (
      <>
        <TonePill tone={STATUS[status].tone}>{STATUS[status].label}</TonePill>
        {message && status !== 'sent' && <span className="mt-1 block text-xs text-ink-500">{message}</span>}
      </>
    ),
  },
];

export function IndexNowPage() {
  const list = useAdminList<SeoIndexNowEntry, SeoIndexNowMeta>('/seo/indexnow', { filters: ['status'] });
  const canEdit = useCanEditSeo();
  const { meta } = list;
  const count = (status: SeoIndexNowEntry['status']) => (meta ? number(meta.counts[status] ?? 0) : '–');
  return (
    <>
      <PageHeader title="IndexNow" />
      {meta && !meta.is_on && <OffNote meta={meta} />}
      {!list.error && (
        <StatRow columns={3} className="mb-4">
          <StatCard label="Sent in 30 days" value={count('sent')} icon={<CircleCheck />} help="While IndexNow is on, new and changed pages go by themselves within a minute. Google does not take part; it reads the sitemap." />
          <StatCard label="Waiting" value={count('queued')} icon={<Clock />} />
          <StatCard label="Failed in 30 days" value={count('failed')} icon={<CircleX />} />
        </StatRow>
      )}
      {canEdit && meta && <SendCard meta={meta} onSent={list.reload} />}
      <Card flush>
        <FilterTabs list={list} name="status" label="Result" tabs={[{ value: '', label: 'All' }, ...Object.entries(STATUS).map(([value, { label }]) => ({ value, label }))]} />
        <FilterBar list={list} search="Search by address" />
        <DataTable caption="Pages sent to search engines" list={list} columns={COLUMNS} rowKey={(row) => row.id} empty={<EmptyState compact icon={<Send />} title="Nothing sent yet" text="Pages appear here once IndexNow is on and something changes in the shop." />} />
      </Card>
    </>
  );
}

function OffNote({ meta: { has_key, is_public } }: { meta: SeoIndexNowMeta }) {
  const { can } = useAdmin();
  return (
    <Alert
      title="IndexNow is off"
      className="mb-4"
      action={
        !has_key &&
        can('settings', 'edit') && (
          <Button variant="outline" size="sm" href="/admin/settings/seo#indexnow">
            Enter the key
          </Button>
        )
      }
    >
      {!has_key && 'It needs a key that you make up yourself. '}
      {!is_public && 'It starts when the shop runs on its own domain.'}
    </Alert>
  );
}

function SendCard({ meta: { is_on, changed_this_week }, onSent }: { meta: SeoIndexNowMeta; onSent: () => void }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState<'list' | 'week' | null>(null);

  async function send(kind: 'list' | 'week') {
    const urls = text.split(/\s+/).filter(Boolean);
    if (kind === 'list' && !urls.length) return setError('Enter at least one address.');
    setSending(kind);
    setError(undefined);
    try {
      const { queued } = await adminApi.post<{ queued: number }>('/seo/indexnow', kind === 'list' ? { urls } : {});
      toast.success(`${plural(queued, 'page')} will be sent within a minute`);
      if (kind === 'list') setText('');
      onSent();
    } catch (cause) {
      const field = cause instanceof ApiError ? Object.values(cause.fields)[0] : undefined;
      if (field) setError(field);
      else toast.error(errorMessage(cause));
    } finally {
      setSending(null);
    }
  }

  return (
    <Card className="mb-4">
      <CardHeader title="Send pages now" />
      <Field label="Addresses, one per line" error={error}>
        <Textarea rows={3} value={text} disabled={!is_on} placeholder={'/offers\n/category/books-textbooks'} onChange={(e) => setText(e.target.value)} />
      </Field>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button icon={<Send size={16} />} disabled={!is_on || sending !== null} loading={sending === 'list'} onClick={() => void send('list')}>
          Send these pages
        </Button>
        <Button variant="outline" disabled={!is_on || !changed_this_week || sending !== null} loading={sending === 'week'} onClick={() => void send('week')}>
          Send what changed this week ({number(changed_this_week)})
        </Button>
      </div>
    </Card>
  );
}
