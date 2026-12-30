'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/format';

export interface RankRow {
  /** The name, when it is not unique. */
  key?: string;
  name: string;
  value: number;
  /** Second line in small letters. */
  detail?: string | null;
  /** After the number in small letters, e.g. the share or a <Delta plain />. */
  note?: ReactNode;
  /** Lucide icon, flag or picture. */
  icon?: ReactNode;
  href?: string;
  /** Instead of a link, e.g. to filter the page by this row. */
  onPick?: () => void;
}

interface RankListProps {
  label: string;
  rows: RankRow[];
  format?: (value: number) => string;
  /** Colour of the bars; the first colour of the charts by default. */
  color?: string;
  className?: string;
}

/** Ranked names, each with a bar behind it: sources, countries, pages, payment methods and similar short lists. */
export function RankList({ label, rows, format = inr, color = 'var(--chart-1)', className }: RankListProps) {
  const top = Math.max(1, ...rows.map((row) => row.value));
  return (
    <ul aria-label={label} className={cn('grid grid-cols-1 gap-1', className)}>
      {rows.map((row) => {
        const content = (
          <>
            <span aria-hidden className="absolute inset-y-0 left-0 rounded-lg transition-[width] duration-300" style={{ width: `${Math.max(1.5, (Math.max(0, row.value) / top) * 100)}%`, background: `color-mix(in srgb, ${color} 13%, var(--color-surface))` }} />
            {row.icon && <span className="relative flex w-6 shrink-0 justify-center text-ink-600 [&_svg]:size-4.25">{row.icon}</span>}
            <span className="relative min-w-0 flex-1">
              <span title={row.name} className="block truncate">
                {row.name}
              </span>
              {row.detail && (
                <span title={row.detail} className="block truncate text-xs text-ink-500">
                  {row.detail}
                </span>
              )}
            </span>
            <span className="relative flex shrink-0 items-center gap-2">
              <span className="font-semibold text-ink-950 tabular-nums">{format(row.value)}</span>
              {row.note && <span className="min-w-12 text-right text-[12.5px] text-ink-600 tabular-nums">{row.note}</span>}
            </span>
          </>
        );
        const look = 'relative flex min-h-9 w-full items-center gap-2 rounded-lg px-2.5 py-1 text-left text-[13.5px] leading-tight text-ink-900';
        const active = 'transition-colors hover:bg-soft hover:text-brand-700';
        return (
          <li key={row.key ?? row.name}>
            {row.href ? (
              <Link href={row.href} className={cn(look, active)}>
                {content}
              </Link>
            ) : row.onPick ? (
              <button type="button" onClick={row.onPick} className={cn(look, active)}>
                {content}
              </button>
            ) : (
              <div className={look}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
