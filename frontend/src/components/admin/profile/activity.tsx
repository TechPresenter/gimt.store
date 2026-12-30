'use client';

import { History } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdminList } from '@/lib/admin/use-admin-list';
import { dateTime } from '@/lib/format';
import type { AuditEntry } from '@/types/admin';
import { ChartCard } from '../kit/chart-card';
import { DataTable, type AdminColumn } from '../kit/data-table';

const COLUMNS: AdminColumn<AuditEntry>[] = [
  { key: 'what', header: 'What', phone: 'title', cell: (entry) => <span className="font-medium break-words">{entry.summary ?? entry.action.replaceAll(/[._]/g, ' ')}</span> },
  { key: 'when', header: 'When', className: 'whitespace-nowrap', cell: (entry) => dateTime(entry.created_at) },
  { key: 'ip', header: 'IP address', cell: (entry) => entry.ip ?? '–' },
];

export function Activity() {
  const list = useAdminList<AuditEntry>('/profile/activity');
  return (
    <ChartCard title="Activity" icon={<History />} flush>
      <DataTable caption="What you did in the panel" columns={COLUMNS} list={list} rowKey={(entry) => entry.id} empty={<EmptyState compact icon={<History />} title="Nothing yet" text="What you change in this panel is listed here." />} />
    </ChartCard>
  );
}
