'use client';

import { CircleCheck, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { DataTable, type AdminColumn } from '@/components/admin/kit/data-table';
import { TonePill } from '@/components/admin/kit/status-pill';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { number } from '@/lib/format';
import type { ClickRow } from '@/types/analytics';
import { OpenInShop, pageHref } from '../shared/traffic-table';
import type { Traffic } from '../shared/use-traffic';

const FIRST = 8;

/** Places where people click in vain, worst first. */
export function Trouble({ rows, traffic }: { rows: ClickRow[]; traffic: Traffic }) {
  const [all, setAll] = useState(false);
  const columns: AdminColumn<ClickRow>[] = [
    {
      key: 'target',
      header: 'What was clicked',
      phone: 'title',
      className: 'max-w-xs',
      cell: (row) => <span className="block truncate font-medium" title={row.target}>“{row.target}”</span>,
    },
    {
      key: 'page',
      header: 'On the page',
      className: 'w-1/2 max-w-0 min-w-44',
      cell: (row) => (
        <Link href={pageHref(row.path, traffic)} className="block min-w-0 hover:text-brand-700">
          <span className="block truncate">{row.title || row.path}</span>
          {row.title && <span className="block truncate text-[12.5px] text-ink-500">{row.path}</span>}
        </Link>
      ),
    },
    { key: 'rage', header: 'Rage clicks', align: 'right', className: 'tabular-nums', cell: (row) => (row.rage ? <TonePill tone="rose">{number(row.rage)}</TonePill> : '0') },
    { key: 'dead', header: 'Dead clicks', align: 'right', className: 'tabular-nums', cell: (row) => (row.dead ? <TonePill tone="amber">{number(row.dead)}</TonePill> : '0') },
    { key: 'open', header: '', align: 'right', cell: (row) => <OpenInShop path={row.path} /> },
  ];
  return (
    <ChartCard
      title="Where visitors get stuck"
      help="Open the page in the shop, best on a phone, and click there yourself. Usually a picture looks like a button, a button is slow, or something covers it."
      icon={<TriangleAlert />}
      flush
    >
      <DataTable
        caption="Pages with rage clicks or dead clicks"
        columns={columns}
        rows={all ? rows : rows.slice(0, FIRST)}
        rowKey={(row) => `${row.path} ${row.target}`}
        empty={<EmptyState compact icon={<CircleCheck />} title="Nobody got stuck" text="In this period nobody clicked in vain. Such places appear here with the page and the words on the button." />}
      />
      {rows.length > FIRST && (
        <div className="border-t border-line px-4.5 py-2.5 text-center">
          <Button variant="ghost" size="sm" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `Show all ${number(rows.length)}`}
          </Button>
        </div>
      )}
    </ChartCard>
  );
}
