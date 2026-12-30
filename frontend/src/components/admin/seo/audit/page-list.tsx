'use client';

import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { usePanel } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Card } from '@/components/ui/card';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { number } from '@/lib/format';
import type { SeoAudit, SeoAuditPage } from '@/types/seo';
import { readable, ScorePill, SEVERITY } from '../shared';
import { PagePanel } from './page-panel';
import { hasPages } from './problem';

const STATES = [
  { value: 'indexable', label: 'Open to search engines' },
  { value: 'hidden', label: 'Hidden on purpose' },
  { value: 'redirect', label: 'Redirects' },
  { value: 'error', label: 'Errors' },
  { value: 'blocked', label: 'Blocked by robots.txt' },
];
const SEVERITIES = Object.entries(SEVERITY).map(([value, { label }]) => ({ value, label: `With problems: ${label.toLowerCase()}` }));

/** Status of a page in words. */
export function PageState({ page: { state, status, indexable } }: { page: SeoAuditPage }) {
  if (state === 'blocked') return <TonePill tone="gray">Blocked</TonePill>;
  if (!status) return <TonePill tone="rose">No answer</TonePill>;
  if (status >= 400) return <TonePill tone="rose">Error {status}</TonePill>;
  if (status >= 300) return <TonePill tone="blue">Redirect</TonePill>;
  return indexable ? <TonePill tone="mint">Open</TonePill> : <TonePill tone="gray">Hidden</TonePill>;
}

export function PageList({ audit }: { audit: SeoAudit }) {
  const list = useAdminList<SeoAuditPage>(`/seo/audits/${audit.id}/pages`, { filters: ['problem', 'severity', 'state'], defaults: { sort: 'worst' } });
  const panel = usePanel<number>();
  const columns: AdminColumn<SeoAuditPage>[] = [
    {
      key: 'path',
      header: 'Page',
      sort: 'path',
      phone: 'title',
      className: 'max-w-lg',
      cell: (page) => (
        <button type="button" onClick={() => panel.show(page.id)} className="group block w-full text-left">
          <span className="block font-semibold break-all text-ink-900 group-hover:text-brand-700">{readable(page.path)}</span>
          {(page.title || page.redirect_to) && <span className="mt-0.5 line-clamp-1 text-xs text-ink-500">{page.redirect_to ? `leads to ${readable(page.redirect_to)}` : page.title}</span>}
        </button>
      ),
    },
    { key: 'state', header: 'Status', cell: (page) => <PageState page={page} /> },
    { key: 'score', header: 'Score', align: 'right', phone: 'aside', sort: { asc: 'worst', desc: 'best' }, cell: ({ score }) => (score === null ? '–' : <ScorePill score={score} />) },
    { key: 'problems', header: 'Problems', align: 'right', cell: ({ problems }) => problems.length || '–' },
    { key: 'inlinks', header: 'Links to it', align: 'right', from: 'xl', sort: { asc: 'links', desc: 'links_desc' }, cell: ({ inlinks }) => number(inlinks) },
    { key: 'depth', header: 'Clicks from home', align: 'right', from: 'xl', sort: { asc: 'depth', desc: 'depth_desc' }, cell: ({ depth }) => depth ?? '–' },
    { key: 'answer', header: 'Answer', align: 'right', from: '2xl', sort: { asc: 'fast', desc: 'slow' }, cell: ({ answer_ms }) => (answer_ms === null ? '–' : `${number(answer_ms)} ms`) },
  ];
  const kind = audit.problems.filter(hasPages).map(({ code, title }) => ({ value: code, label: title }));
  return (
    <Card flush>
      <FilterBar
        list={list}
        search="Search by address or title"
        filters={[
          { name: 'state', label: 'Status', all: 'Every status', options: STATES },
          { name: 'severity', label: 'Severity', all: 'With and without problems', options: SEVERITIES },
          { name: 'problem', label: 'Problem', all: 'Every problem', options: kind },
        ]}
      >
        <ExportButton name="site-check-pages" path={list.path} query={{ ...list.query, format: 'csv' }} />
      </FilterBar>
      <DataTable caption="Pages of the check" list={list} columns={columns} rowKey={(page) => page.id} />
      <PagePanel audit={audit.id} page={panel.item} open={panel.open} onClose={panel.close} />
    </Card>
  );
}
