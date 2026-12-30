'use client';

import { CircleCheck } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { usePanel } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdminList } from '@/lib/admin/use-admin-list';
import type { SeoAudit, SeoAuditIssue, SeoProblemCount } from '@/types/seo';
import { readable } from '../shared';
import { PagePanel } from './page-panel';
import { ProblemCard } from './problem';

/** Everything the check found, grouped by kind and worst first. */
export function ProblemList({ audit }: { audit: SeoAudit }) {
  const panel = usePanel<number>();
  return (
    <Card flush>
      {audit.problems.length ? (
        audit.problems.map((problem) => <Problem key={problem.code} audit={audit.id} problem={problem} onPage={panel.show} />)
      ) : (
        <EmptyState compact icon={<CircleCheck />} title="Nothing to improve" text="This check found no problems." />
      )}
      <PagePanel audit={audit.id} page={panel.item} open={panel.open} onClose={panel.close} />
    </Card>
  );
}

function Problem({ audit, problem, onPage }: { audit: number; problem: SeoProblemCount; onPage: (page: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <ProblemCard problem={problem}>
      <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide the places' : 'Show the places'}
      </Button>
      {open && <Places audit={audit} code={problem.code} onPage={onPage} />}
    </ProblemCard>
  );
}

function Places({ audit, code, onPage }: { audit: number; code: string; onPage: (page: number) => void }) {
  const list = useAdminList<SeoAuditIssue>(`/seo/audits/${audit}/issues`, { fixed: { code }, defaults: { sort: 'newest' }, perPage: 10, local: true });
  const columns: AdminColumn<SeoAuditIssue>[] = [
    {
      key: 'page',
      header: 'Page',
      phone: 'title',
      cell: ({ path, page_id }) =>
        path && page_id ? (
          <button type="button" onClick={() => onPage(page_id)} className="text-left font-semibold break-all text-ink-900 hover:text-brand-700 hover:underline">
            {readable(path)}
          </button>
        ) : (
          <span className="font-semibold text-ink-900">Whole site</span>
        ),
    },
    { key: 'detail', header: 'What was found', cell: ({ detail }) => <span className="break-words">{detail ? readable(detail) : '–'}</span> },
    { key: 'new', header: '', align: 'right', phone: 'aside', cell: ({ is_new }) => is_new && <TonePill tone="rose">New</TonePill> },
  ];
  return (
    <div className="w-full overflow-hidden rounded-xl border border-line">
      <DataTable caption="Places with this problem" list={list} columns={columns} rowKey={(row) => row.id} />
    </div>
  );
}
