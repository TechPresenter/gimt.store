import { MousePointerClick } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { TonePill } from '@/components/admin/kit/status-pill';
import { EmptyState } from '@/components/ui/empty-state';
import { number } from '@/lib/format';
import type { ClickRow } from '@/types/analytics';

const trouble = (count: number, tone: 'rose' | 'amber') => (count ? <TonePill tone={tone}>{number(count)}</TonePill> : <span className="text-ink-500">0</span>);

const COLUMNS: AdminColumn<ClickRow>[] = [
  { key: 'target', header: 'What was clicked', phone: 'title', className: 'max-w-64', cell: ({ target }) => <span className="block font-medium break-words">{target}</span> },
  { key: 'clicks', header: 'Clicks', align: 'right', phone: 'aside', cell: ({ clicks }) => <b className="font-semibold text-ink-950 tabular-nums">{number(clicks)}</b> },
  { key: 'rage', header: 'Annoyed', align: 'right', cell: ({ rage }) => trouble(rage, 'rose') },
  { key: 'dead', header: 'In vain', align: 'right', cell: ({ dead }) => trouble(dead, 'amber') },
];

export const ClickCard = ({ clicks, isOfEveryone }: { clicks: ClickRow[]; /** The filters were left out. */ isOfEveryone: boolean }) => (
  <ChartCard
    title="What is clicked"
    icon={<MousePointerClick />}
    help="Annoyed: three or more fast clicks on one spot, mostly because something does not react. In vain: clicks on something that is no button and no link."
    footer={isOfEveryone ? 'These are the clicks of all visitors: clicks can only be filtered by device.' : undefined}
    flush
  >
    <div className="flex-1 border-t border-line">
      <DataTable
        caption="What is clicked on this page"
        columns={COLUMNS}
        rows={clicks}
        rowKey={(row) => row.target}
        empty={<EmptyState compact icon={<MousePointerClick />} title="No clicks in this period" text="Clicked buttons, links and pictures are listed here, also the ones that do not react." />}
      />
    </div>
  </ChartCard>
);
