import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Skeleton } from './skeleton';

export interface Column<Row> {
  key: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  align?: 'left' | 'right' | 'center';
  /** Hide on narrow screens. */
  from?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

interface DataTableProps<Row> {
  /** Read out by screen readers. */
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string | number;
  /** Placeholder rows instead of data. */
  loading?: boolean;
  /** Shown when there are no rows, usually <EmptyState compact />. */
  empty?: ReactNode;
  /** Dims the rows while the next page loads. */
  stale?: boolean;
  className?: string;
}

const FROM = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell' } as const;
const ALIGN = { left: 'text-left', right: 'text-right', center: 'text-center' } as const;

/** Column-driven table. Wide tables scroll inside their own box, never the page. */
export function DataTable<Row>({ caption, columns, rows, rowKey, loading, empty, stale, className }: DataTableProps<Row>) {
  if (!loading && !rows.length && empty) return empty;
  const cellClass = (c: Column<Row>) => cn('px-4 py-3', ALIGN[c.align ?? 'left'], c.from && FROM[c.from], c.className);
  return (
    <div className={cn('overflow-x-auto', className)}>
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line bg-soft text-xs font-semibold text-ink-500">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn(cellClass(c), 'py-2.5 font-semibold whitespace-nowrap')}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody aria-busy={loading || stale || undefined} className={cn('divide-y divide-line transition-opacity', stale && 'opacity-60')}>
          {loading
            ? Array.from({ length: 6 }, (_, i) => (
                <tr key={i}>
                  {columns.map((c) => (
                    <td key={c.key} className={cellClass(c)}>
                      <Skeleton className="h-4 w-full max-w-32" />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => (
                <tr key={rowKey(row)} className="text-ink-900 transition-colors hover:bg-soft">
                  {columns.map((c) => (
                    <td key={c.key} className={cellClass(c)}>
                      {c.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  );
}
