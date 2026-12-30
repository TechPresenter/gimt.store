'use client';

import { ArrowDown, ArrowUp, ChevronsUpDown, SearchX, X } from 'lucide-react';
import { createContext, use, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useToast } from '@/components/providers/toast';
import { Button, IconButton } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/choice';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/api-client';
import type { AdminList } from '@/lib/admin/use-admin-list';
import { cn } from '@/lib/cn';
import { number } from '@/lib/format';
import { ErrorState } from './states';

export interface AdminColumn<Row> {
  key: string;
  /** Column title, and the label on phone cards. '' for a column of buttons. */
  header: string;
  cell: (row: Row) => ReactNode;
  align?: 'left' | 'right' | 'center';
  /** `sort` value of the API: one value, or one per direction. */
  sort?: string | { asc: string; desc: string };
  /** Hidden below this window width. Phones show it on the card anyway. */
  from?: 'lg' | 'xl' | '2xl';
  /** Place on the phone card: heading, beside the heading, or left out. Default: label and value. */
  phone?: 'title' | 'aside' | 'hide';
  className?: string;
}

export interface BulkAction<Row> {
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  /** Gets the selected rows. Ask with useConfirm() here if needed; return false to keep the selection. */
  run: (rows: Row[]) => Promise<unknown>;
}

interface DataTableProps<Row> {
  /** Read out by screen readers. */
  caption: string;
  columns: AdminColumn<Row>[];
  rowKey: (row: Row) => string | number;
  /** Result of useAdminList: brings rows, sorting, paging, loading and error states. */
  list?: AdminList<Row, string, unknown>;
  /** Or plain rows, e.g. the items of one order. */
  rows?: Row[];
  /** For plain rows that the parent sorts: the current `sort` value of a column, and a click on another one. */
  sort?: string;
  onSort?: (sort: string) => void;
  /** Adds checkboxes. */
  bulkActions?: BulkAction<Row>[];
  /** Shown when there is nothing at all, usually <EmptyState compact />. Searches without a match get their own text. */
  empty?: ReactNode;
  rowClass?: (row: Row) => string | false | undefined;
  className?: string;
}

const FROM = { lg: 'max-lg:hidden', xl: 'max-xl:hidden', '2xl': 'max-2xl:hidden' } as const;
const ALIGN = { left: 'text-left', right: 'text-right whitespace-nowrap', center: 'text-center' } as const;
const PHONE = '(max-width: 767px)';

/** The window a table is drawn in when it is not this one: the preview of a look. */
export const ScreenContext = createContext<Window | null>(null);

export function useIsPhone(): boolean {
  const screen = use(ScreenContext);
  const watch = useCallback(
    (notify: () => void) => {
      const media = (screen ?? window).matchMedia(PHONE);
      media.addEventListener('change', notify);
      return () => media.removeEventListener('change', notify);
    },
    [screen],
  );
  return useSyncExternalStore(watch, () => (screen ?? window).matchMedia(PHONE).matches, () => false);
}

/** Table of the admin panel: a sticky header on wide screens, cards on phones. Put it in <Card flush>. */
export function DataTable<Row>({ caption, columns, rowKey, list, rows: ownRows, sort, onSort, bulkActions, empty, rowClass, className }: DataTableProps<Row>) {
  const isPhone = useIsPhone();
  const rows = list ? list.rows : (ownRows ?? null);
  const [selected, setSelected] = useState<ReadonlySet<string | number>>(new Set());
  const picked = rows?.filter((row) => selected.has(rowKey(row))) ?? [];

  if (list?.error && !list.loading) return <ErrorState compact message={list.error.message} onRetry={list.reload} />;
  if (rows && !rows.length && !list?.loading) {
    if (!list?.activeCount) return empty ?? <EmptyState compact icon={<SearchX />} title="Nothing here yet" />;
    return (
      <EmptyState
        compact
        icon={<SearchX />}
        title="No matches"
        text="Nothing fits this search and these filters."
        action={
          <Button variant="outline" onClick={list.reset}>
            Clear filters
          </Button>
        }
      />
    );
  }

  const toggle = (row: Row, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(rowKey(row));
    else next.delete(rowKey(row));
    setSelected(next);
  };
  const shared = { columns, rows, rowKey, rowClass, selected, toggle: bulkActions && toggle, stale: !!list?.loading && !!rows };

  return (
    <div className={className}>
      {!!bulkActions && picked.length > 0 && <BulkBar rows={picked} actions={bulkActions} onClear={() => setSelected(new Set())} />}
      {isPhone ? (
        <Cards {...shared} caption={caption} />
      ) : (
        <Table {...shared} caption={caption} sort={list?.sort ?? sort} onSort={list ? (next) => list.set({ sort: next }) : onSort} picked={picked.length} onAll={(on) => setSelected(new Set(on ? rows?.map(rowKey) : []))} />
      )}
      {list?.meta && list.meta.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
          <p className="text-[13px] text-ink-500">
            Showing {number((list.meta.page - 1) * list.meta.per_page + 1)}–{number(Math.min(list.meta.page * list.meta.per_page, list.meta.total))} of {number(list.meta.total)}
          </p>
          <Pagination page={list.meta.page} totalPages={list.meta.total_pages} onPage={list.setPage} />
        </div>
      )}
    </div>
  );
}

interface ViewProps<Row> {
  caption: string;
  columns: AdminColumn<Row>[];
  rows: Row[] | null;
  rowKey: (row: Row) => string | number;
  rowClass?: (row: Row) => string | false | undefined;
  selected: ReadonlySet<string | number>;
  toggle?: (row: Row, on: boolean) => void;
  stale: boolean;
}

function Table<Row>({ caption, columns, rows, rowKey, rowClass, selected, toggle, stale, sort, onSort, picked, onAll }: ViewProps<Row> & { sort?: string; onSort?: (sort: string) => void; /** Selected rows of this page. */ picked: number; onAll: (on: boolean) => void }) {
  const allSelected = !!rows && picked === rows.length;
  const box = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);

  // A box that scrolls sideways cannot have a header that sticks to the page, so it only scrolls when it has to.
  useEffect(() => {
    const el = box.current;
    const table = el?.firstElementChild;
    if (!el || !table) return;
    const observer = new ResizeObserver(() => setScrolls(table.scrollWidth > el.clientWidth + 1));
    observer.observe(el);
    observer.observe(table);
    return () => observer.disconnect();
  }, []);

  const cellClass = (c: AdminColumn<Row>) => cn('px-2.5 first:pl-5 last:pr-5', ALIGN[c.align ?? 'left'], c.from && FROM[c.from], c.className);

  return (
    <div ref={box} className={cn('relative', scrolls && 'overflow-x-auto')}>
      <table className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className={cn('text-[13.5px] font-semibold text-ink-900', !scrolls && 'sticky top-(--topbar) z-10')}>
          <tr className="bg-head shadow-[inset_0_-1px_0_var(--color-line)]">
            {toggle && (
              <th scope="col" className="w-10 pl-5">
                <Checkbox label={<span className="sr-only">Select all rows on this page</span>} checked={allSelected} ref={(el) => void (el && (el.indeterminate = !allSelected && picked > 0))} onChange={(e) => onAll(e.target.checked)} />
              </th>
            )}
            {columns.map((c) => (
              <SortableHead key={c.key} column={c} className={cellClass(c)} current={sort} onSort={onSort} />
            ))}
          </tr>
        </thead>
        <tbody aria-busy={!rows || stale || undefined} className={cn('divide-y divide-line transition-opacity', stale && 'opacity-60')}>
          {!rows
            ? Array.from({ length: 8 }, (_, i) => (
                <tr key={i}>
                  {toggle && <td />}
                  {columns.map((c) => (
                    <td key={c.key} className={cn(cellClass(c), 'py-3.5')}>
                      <Skeleton className="h-4 w-full max-w-32 rounded" />
                    </td>
                  ))}
                </tr>
              ))
            : rows.map((row) => {
                const on = selected.has(rowKey(row));
                return (
                  <tr key={rowKey(row)} className={cn('text-ink-900 transition-colors', on ? 'bg-brand-50/70' : 'hover:bg-soft', rowClass?.(row))}>
                    {toggle && (
                      <td className="w-10 pl-5">
                        <Checkbox label={<span className="sr-only">Select row</span>} checked={on} onChange={(e) => toggle(row, e.target.checked)} />
                      </td>
                    )}
                    {columns.map((c) => (
                      <td key={c.key} className={cn(cellClass(c), 'py-2.5')}>
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
        </tbody>
      </table>
    </div>
  );
}

function SortableHead<Row>({ column, className, current, onSort }: { column: AdminColumn<Row>; className: string; current?: string; onSort?: (sort: string) => void }) {
  const { sort, header, align } = column;
  const both = typeof sort === 'object';
  const direction = !sort ? undefined : both ? (current === sort.asc ? 'ascending' : current === sort.desc ? 'descending' : undefined) : current === sort ? 'other' : undefined;
  const classes = cn(className, 'py-2.5 font-semibold whitespace-nowrap');
  if (!sort || !onSort) {
    return (
      <th scope="col" className={classes}>
        {header || <span className="sr-only">Actions</span>}
      </th>
    );
  }
  const Arrow = direction === 'ascending' ? ArrowUp : direction ? ArrowDown : ChevronsUpDown;
  return (
    <th scope="col" aria-sort={direction ?? 'none'} className={classes}>
      <button type="button" onClick={() => onSort(both ? (direction === 'descending' ? sort.asc : sort.desc) : sort)} className={cn('-my-1 inline-flex min-h-8 items-center gap-1 hover:text-brand-700', align === 'right' && 'flex-row-reverse', direction && 'text-brand-700')}>
        {header}
        <Arrow size={14} aria-hidden className={cn(!direction && 'text-ink-500/70')} />
      </button>
    </th>
  );
}

function Cards<Row>({ caption, columns, rows, rowKey, rowClass, selected, toggle, stale }: ViewProps<Row>) {
  if (!rows) {
    return (
      <div className="space-y-3 p-4" role="status" aria-label="Loading">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
    );
  }
  const title = columns.find((c) => c.phone === 'title') ?? columns[0];
  const asides = columns.filter((c) => c.phone === 'aside');
  const fields = columns.filter((c) => !c.phone && c !== title);
  const facts = fields.filter((c) => c.header);
  const buttons = fields.filter((c) => !c.header);
  return (
    <ul aria-label={caption} aria-busy={stale || undefined} className={cn('divide-y divide-line transition-opacity', stale && 'opacity-60')}>
      {rows.map((row) => {
        const on = selected.has(rowKey(row));
        return (
          <li key={rowKey(row)} className={cn('px-4 py-3.5 text-ink-900', on && 'bg-brand-50/70', rowClass?.(row))}>
            <div className="flex items-start gap-3">
              {toggle && <Checkbox className="-my-1.5" label={<span className="sr-only">Select row</span>} checked={on} onChange={(e) => toggle(row, e.target.checked)} />}
              <div className="min-w-0 flex-1">{title?.cell(row)}</div>
              {asides.length > 0 && <div className="flex shrink-0 flex-col items-end gap-1">{asides.map((c) => <div key={c.key}>{c.cell(row)}</div>)}</div>}
            </div>
            {facts.length > 0 && (
              <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2">
                {facts.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-xs text-ink-500">{c.header}</dt>
                    <dd className="mt-0.5 text-sm break-words">{c.cell(row)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {buttons.length > 0 && <div className="mt-2.5 flex flex-wrap justify-end gap-2">{buttons.map((c) => <div key={c.key}>{c.cell(row)}</div>)}</div>}
          </li>
        );
      })}
    </ul>
  );
}

function BulkBar<Row>({ rows, actions, onClear }: { rows: Row[]; actions: BulkAction<Row>[]; onClear: () => void }) {
  const toast = useToast();
  const [running, setRunning] = useState<string | null>(null);

  async function run(action: BulkAction<Row>) {
    setRunning(action.label);
    try {
      if ((await action.run(rows)) !== false) onClear();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setRunning(null);
    }
  }

  return (
    <div role="region" aria-label="Selected rows" className="flex flex-wrap items-center gap-2 border-b border-brand-100 bg-brand-50 px-4 py-2">
      <p role="status" className="mr-2 text-sm font-semibold text-brand-900">
        {number(rows.length)} selected
      </p>
      {actions.map((action) => (
        <Button key={action.label} size="sm" variant={action.danger ? 'danger' : 'outline'} icon={action.icon} loading={running === action.label} disabled={!!running} onClick={() => void run(action)}>
          {action.label}
        </Button>
      ))}
      <IconButton size="sm" className="ml-auto" label="Clear selection" icon={<X size={17} />} onClick={onClear} />
    </div>
  );
}
