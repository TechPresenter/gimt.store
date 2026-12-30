'use client';

import { Search } from 'lucide-react';
import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode, useState } from 'react';
import { cn } from '@/lib/cn';
import { BOX } from './parts';

export interface ListEntry {
  key: string;
  content: ReactNode;
  /** Heading above the first entry of a group. */
  group?: string;
  chosen?: boolean;
}

interface SearchListProps {
  label: string;
  query: string;
  onQuery: (query: string) => void;
  entries: ListEntry[];
  onPick: (key: string) => void;
  placeholder: string;
  /** Shown when nothing matches. */
  empty: ReactNode;
  /** Between the search box and the list, e.g. filters. */
  children?: ReactNode;
  listClass?: string;
}

/** Search box with its matches below it, for the inside of a panel or dialog. Arrow keys move, Enter picks. */
export function SearchList({ label, query, onQuery, entries, onPick, placeholder, empty, children, listClass = 'max-h-72' }: SearchListProps) {
  const id = useId();
  const [active, setActive] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const chosen = entries.find((entry) => entry.chosen)?.key;
  const current = entries.find((entry) => entry.key === active) ?? (query ? entries[0] : entries.find((entry) => entry.chosen));

  useEffect(() => {
    if (chosen) list.current?.querySelector('[data-chosen]')?.scrollIntoView({ block: 'center' });
  }, [chosen]);

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const at = current ? entries.indexOf(current) : -1;
      const next = entries.at(e.key === 'ArrowDown' ? (at + 1) % entries.length : at < 0 ? -1 : at - 1);
      if (!next) return;
      setActive(next.key);
      document.getElementById(`${id}-${entries.indexOf(next)}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (current) onPick(current.key);
    }
  }

  return (
    <>
      <div className="relative">
        <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-500" />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-expanded
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={current ? `${id}-${entries.indexOf(current)}` : undefined}
          aria-label={placeholder}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            onQuery(e.target.value);
            setActive(null);
            list.current?.scrollTo(0, 0);
          }}
          onKeyDown={onKeyDown}
          className={cn(BOX, 'h-9 w-full pr-2.5 pl-9')}
        />
      </div>
      {children}
      <ul ref={list} id={id} role="listbox" aria-label={label} className={cn('-mx-1.5 mt-2 overflow-y-auto overscroll-contain px-1.5', listClass)}>
        {entries.map((entry, i) => (
          <li key={entry.key} role="presentation">
            {entry.group && entry.group !== entries[i - 1]?.group && <p className={cn('px-2 pb-1 text-xs font-semibold text-ink-500', i > 0 && 'pt-3')}>{entry.group}</p>}
            <div
              id={`${id}-${i}`}
              role="option"
              aria-selected={entry.key === current?.key}
              data-chosen={entry.chosen || undefined}
              onClick={() => onPick(entry.key)}
              onMouseMove={() => active !== entry.key && setActive(entry.key)}
              className={cn('cursor-pointer rounded-lg px-2 py-1.5 text-[13px] text-ink-900', entry.key === current?.key && 'bg-brand-50', entry.chosen && 'ring-1 ring-brand-300 ring-inset')}
            >
              {entry.content}
            </div>
          </li>
        ))}
      </ul>
      {!entries.length && <div role="status" className="px-2 py-5 text-center text-[13px] text-ink-500">{empty}</div>}
    </>
  );
}
