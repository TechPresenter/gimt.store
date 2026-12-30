'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { useConfirm } from '@/components/admin/kit/confirm';
import { useToast } from '@/components/providers/toast';
import { adminApi } from '@/lib/admin/api';

/** Form values for a record, or the blank form for a new one. Only the keys of `blank` are taken. */
export function valuesFrom<T extends object>(blank: T, record: Partial<T> | null): T {
  if (!record) return blank;
  const entries = (Object.keys(blank) as (keyof T)[]).map((key) => [key, record[key] ?? blank[key]]);
  return Object.fromEntries(entries) as T;
}

/** Asks, deletes and reports. The API's reason is shown when a record is still in use. */
export function useDelete() {
  const confirm = useConfirm();
  const toast = useToast();
  return async (path: string, noun: string, name: string, text: string): Promise<boolean> => {
    const done = await confirm({ title: `Delete ${noun} “${name}”?`, text, confirmLabel: `Delete ${noun}`, danger: true, run: () => adminApi.del(path) });
    if (done) toast.success(`${noun[0]?.toUpperCase()}${noun.slice(1)} deleted`);
    return done;
  };
}

interface RecordNameProps {
  title: string;
  sub?: ReactNode;
  /** Picture, icon or initials. */
  tile?: ReactNode;
  onOpen?: () => void;
  href?: string;
}

/** First cell of a list: opens the record. */
export function RecordName({ title, sub, tile, onOpen, href }: RecordNameProps) {
  const className = 'group flex w-full items-center gap-3 text-left';
  const content = (
    <>
      {tile}
      <span className="min-w-0">
        <span className="block font-semibold wrap-anywhere text-ink-900 group-hover:text-brand-700">{title}</span>
        {sub && <span className="mt-0.5 block text-xs font-normal wrap-anywhere text-ink-500">{sub}</span>}
      </span>
    </>
  );
  return href ? (
    <Link href={href} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onOpen} className={className}>
      {content}
    </button>
  );
}

/** Number of products that leads to the filtered product list. */
export const ProductCount = ({ count, href, name }: { count: number; href: string; name: string }) =>
  count ? (
    <Link href={href} aria-label={`${count} products of ${name}`} className="font-semibold text-brand-700 hover:underline">
      {count.toLocaleString('en-IN')}
    </Link>
  ) : (
    <span className="text-ink-500">0</span>
  );
