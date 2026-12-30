import { MoveVertical } from 'lucide-react';
import { ChartCard } from '@/components/admin/kit/chart-card';
import { EmptyState } from '@/components/ui/empty-state';
import { percent, plural } from '@/lib/format';
import type { AnalyticsBehaviour } from '@/types/analytics';
import { KINDS } from '../shared/names';

const STEPS = [25, 50, 75, 100];

/** For every kind of page: how many of its readers came down to a quarter, the middle, three quarters and the end. */
export const ScrollDepth = ({ rows }: { rows: AnalyticsBehaviour['scroll'] }) => (
  <ChartCard title="How far people scroll" help="Of a hundred readers, so many saw this part of the page" icon={<MoveVertical />}>
    {rows.length ? (
      <table className="w-full table-fixed border-collapse text-[13px]">
        <caption className="sr-only">Percent of the readers who saw a page down to a quarter, half, three quarters and the end</caption>
        <thead className="text-xs text-ink-600">
          <tr>
            <th scope="col" className="pb-2 text-left font-medium">
              Kind of page
            </th>
            {STEPS.map((step) => (
              <th key={step} scope="col" className="w-[15%] pb-2 text-right font-medium">
                {step === 100 ? 'End' : `${step}%`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const { Icon, label } = KINDS[row.kind];
            return (
              <tr key={row.kind} className="border-t border-line">
                <th scope="row" className="py-2 pr-2 text-left font-normal">
                  <span className="flex items-center gap-2">
                    <Icon size={17} aria-hidden className="shrink-0 text-ink-600 max-sm:hidden" />
                    <span className="min-w-0">
                      <span className="block truncate text-[13.5px] font-medium text-ink-950" title={label}>
                        {label}
                      </span>
                      <span className="block truncate text-xs text-ink-500">{plural(row.views, 'view')}</span>
                    </span>
                  </span>
                </th>
                {row.reached.map((share, i) => (
                  <td key={STEPS[i]} className="py-2 pl-2 text-right align-middle text-ink-950 tabular-nums">
                    {percent(share)}
                    <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-track">
                      <span className="block h-full rounded-full" style={{ width: `${share}%`, background: 'var(--chart-1)' }} />
                    </span>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    ) : (
      <EmptyState compact icon={<MoveVertical />} title="No pages in this period" className="my-auto" />
    )}
  </ChartCard>
);
