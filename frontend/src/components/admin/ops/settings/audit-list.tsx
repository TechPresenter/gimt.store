'use client';

import { History, ShieldCheck } from 'lucide-react';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { ExportButton } from '@/components/admin/kit/export-button';
import { FilterBar } from '@/components/admin/kit/filter-bar';
import { Hint } from '@/components/admin/kit/hint';
import { PageHeader } from '@/components/admin/kit/page-header';
import { usePanel } from '@/components/admin/kit/slide-over';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { dateTime, number, plural } from '@/lib/format';
import type { StaffMember } from '@/types/admin';
import type { AuditDetail, AuditMeta } from '@/types/security';
import { linkClass, Stacked } from '../shared';
import { actionName, areaName, areaOf, inWords } from './audit-names';
import { AuditPanel } from './audit-panel';

type Filter = 'module' | 'action' | 'user' | 'from' | 'to';

const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label);

export function AuditList() {
  const { data: staff } = useAdminData<StaffMember[]>('/staff', { per_page: 100 });
  const list = useAdminList<AuditDetail, AuditMeta, Filter>('/audit', { filters: ['module', 'action', 'user', 'from', 'to'], perPage: 50 });
  const panel = usePanel<AuditDetail>();
  const { modules = [], actions = [], seal } = list.meta ?? {};
  const { module } = list.filters;
  /** An action belongs to one area, so another area begins without one. */
  const set: typeof list.set = (change) => list.set('module' in change ? { ...change, action: '' } : change);

  const columns: AdminColumn<AuditDetail>[] = [
    { key: 'date', header: 'When', className: 'whitespace-nowrap', cell: (entry) => dateTime(entry.created_at) },
    { key: 'user', header: 'Who', cell: (entry) => <Stacked note={entry.ip}><span className="font-medium">{entry.user ?? 'System'}</span></Stacked> },
    {
      key: 'what',
      header: 'What',
      phone: 'title',
      cell: (entry) => (
        <Stacked note={entry.changes.length > 0 && plural(entry.changes.length, 'change')}>
          <button type="button" onClick={() => panel.show(entry)} className={`rounded text-left break-words ${linkClass}`}>
            {inWords(entry)}
          </button>
        </Stacked>
      ),
    },
    { key: 'area', header: 'Area', from: 'lg', cell: (entry) => areaName(areaOf(entry.action)) },
  ];

  return (
    <>
      <PageHeader title="Audit log" badge={seal && <Seal {...seal} />} />
      {seal?.state === 'broken' && (
        <Alert tone="error" title="This log was changed outside the panel" className="mb-4">
          {seal.broken_at ? `Entries from ${dateTime(seal.broken_at)} on` : 'Some entries'} are not as they were written. Somebody with access to the database has changed, removed or added them.
        </Alert>
      )}
      <Card flush>
        <FilterBar
          list={{ ...list, set }}
          search="Search by text, name or address"
          filters={[
            { name: 'module', label: 'Area', all: 'All areas', options: modules.map((name) => ({ value: name, label: areaName(name) })).sort(byLabel) },
            {
              name: 'action',
              label: 'Action',
              all: 'All actions',
              options: actions
                .filter((action) => !module || areaOf(action) === module)
                .map((action) => ({ value: action, label: module ? actionName(action) : `${areaName(areaOf(action))}: ${actionName(action).toLowerCase()}` }))
                .sort(byLabel),
            },
            { name: 'user', label: 'Person', all: 'Everybody', options: (staff ?? []).map(({ id, name }) => ({ value: String(id), label: name })) },
          ]}
          dates
        >
          <ExportButton name="audit-log" path="/audit" query={{ ...list.query, format: 'csv' }} />
        </FilterBar>
        <DataTable caption="Audit log" columns={columns} list={list} rowKey={(entry) => entry.id} empty={<EmptyState compact icon={<History />} title="Nothing recorded yet" text="Every change made in this panel is written down here." />} />
      </Card>
      {panel.item && <AuditPanel entry={panel.item} open={panel.open} onClose={panel.close} />}
    </>
  );
}

function Seal({ state, entries }: AuditMeta['seal']) {
  if (state === 'broken') return null;
  const [label, text] =
    state === 'intact'
      ? ['Unchanged', `${number(entries)} entries are sealed, each one together with the one before it. If somebody changed or removed one in the database, it would show here. New entries are sealed after about ten minutes.`]
      : ['Not sealed yet', 'Entries are sealed by the timer of the server (cron), so that later changes in the database show. It has not run yet.'];
  return (
    <TonePill tone={state === 'intact' ? 'mint' : 'gray'}>
      {state === 'intact' && <ShieldCheck size={15} aria-hidden />} {label} <Hint label={label} text={text} className="text-current" />
    </TonePill>
  );
}
