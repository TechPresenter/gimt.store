'use client';

import { Bookmark, Plus, TableProperties, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { PageHeader } from '@/components/admin/kit/page-header';
import { ErrorState } from '@/components/admin/kit/states';
import { Button, IconButton } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { timeAgo } from '@/lib/admin/dates';
import { useAdmin } from '@/lib/admin/session';
import type { useAdminData } from '@/lib/admin/use-admin-data';
import type { SavedReport } from '@/types/analytics';
import { periodText, repaired, reportHref, splitText } from './config';
import { STARTERS } from './starters';
import { useDeleteReport } from './save';

export function Library({ saved }: { saved: ReturnType<typeof useAdminData<SavedReport[]>> }) {
  const canEdit = useAdmin().can('analytics', 'edit');
  const remove = useDeleteReport();
  const columns: AdminColumn<SavedReport>[] = [
    {
      key: 'name',
      header: 'Report',
      phone: 'title',
      cell: (row) => (
        <Link href={reportHref(row.config, undefined, row.id)} className="flex min-h-8 items-center gap-2.5 font-semibold text-ink-950 hover:text-brand-700">
          <TableProperties size={17} aria-hidden className="shrink-0 text-ink-500" /> <span className="min-w-0 break-words">{row.name}</span>
        </Link>
      ),
    },
    { key: 'split', header: 'Split by', cell: (row) => splitText(repaired(row.config)) },
    { key: 'period', header: 'Period', cell: (row) => periodText(repaired(row.config)) },
    { key: 'by', header: 'Saved by', from: 'lg', cell: (row) => row.created_by ?? '–' },
    { key: 'updated', header: 'Changed', from: 'lg', cell: (row) => timeAgo(row.updated_at) },
    ...(canEdit
      ? [
          {
            key: 'delete',
            header: '',
            align: 'right',
            cell: (row) => <IconButton size="sm" variant="danger" label={`Delete ${row.name}`} icon={<Trash2 size={16} />} onClick={() => void remove(row).then((done) => done && saved.reload())} />,
          } satisfies AdminColumn<SavedReport>,
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title="Custom reports"
        actions={
          <Button icon={<Plus size={17} />} href={reportHref({})}>
            New report
          </Button>
        }
      />
      <div className="grid gap-4">
        <ChartCard title="Saved reports" icon={<Bookmark />} flush>
          {saved.error ? (
            <ErrorState compact message={saved.error.message} onRetry={saved.reload} />
          ) : !saved.data ? (
            <Skeleton className="mx-4.5 mb-4.5 h-32 rounded-xl" />
          ) : (
            <DataTable
              caption="Saved reports"
              columns={columns}
              rows={saved.data}
              rowKey={(row) => row.id}
              empty={<EmptyState compact icon={<Bookmark />} title="No report was saved yet" text={canEdit ? 'Open one of the reports below or begin a new one. “Save” keeps it here.' : 'Reports that a colleague saves appear here. You can open all reports below.'} />}
            />
          )}
        </ChartCard>
        <section aria-labelledby="starters">
          <h2 id="starters" className="mt-2 mb-3 text-[17px]">
            Ready-made reports
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {STARTERS.map(({ title, text, Icon, config }) => (
              <li key={title}>
                <Link href={reportHref(config)} className="group flex h-full gap-3.5 rounded-panel border border-panel-line bg-surface p-4.5 shadow-card transition hover:border-brand-300 hover:shadow-lift">
                  <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                    <Icon size={20} />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink-950 group-hover:text-brand-700">{title}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-ink-600">{text}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
