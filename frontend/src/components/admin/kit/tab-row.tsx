'use client';

import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Dropdown } from '@/components/ui/dropdown';
import { cn } from '@/lib/cn';

export interface PageTab {
  key: string;
  label: string;
  href: string;
  icon?: ReactNode;
  count?: number;
}

interface TabRowProps {
  label: string;
  /** Key of the open one. */
  active: string;
  tabs: PageTab[];
  /** A card in the page instead of a bar across it. */
  card?: boolean;
  className?: string;
}

/**
 * Pages of a section as tabs. On a computer all of them are in view, on a second line if need be. On a phone the row can be
 * swiped, and "All" opens the whole list.
 */
export function TabRow({ label, active, tabs, card, className }: TabRowProps) {
  const list = useRef<HTMLUListElement>(null);
  const [isCut, setCut] = useState(false);

  const look = useCallback(() => {
    const el = list.current;
    if (el) setCut(el.scrollWidth > el.clientWidth + 1);
  }, []);
  useEffect(() => {
    if (!list.current) return;
    const observer = new ResizeObserver(look);
    observer.observe(list.current);
    return () => observer.disconnect();
  }, [look]);
  useEffect(() => {
    const row = list.current;
    const item = row?.querySelector<HTMLElement>('[aria-current]')?.parentElement;
    if (row && item) row.scrollLeft = item.offsetLeft - (row.clientWidth - item.offsetWidth) / 2;
    look();
  }, [active, tabs.length, isCut, look]); // the button "All" takes away room from the row

  return (
    <nav aria-label={label} className={cn('flex items-center bg-surface print:hidden', card ? 'overflow-hidden rounded-panel border border-panel-line shadow-card' : 'border-b border-line', className)}>
      <ul ref={list} className={cn('scrollbar-none relative flex min-w-0 flex-1 gap-0.5 overflow-x-auto p-1.5 lg:flex-wrap lg:overflow-visible', !card && 'lg:px-5')}>
        {tabs.map((tab) => {
          const on = tab.key === active;
          return (
            <li key={tab.key} className="shrink-0">
              <Link
                href={tab.href}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'flex h-9.5 items-center gap-2 rounded-[10px] px-3 text-[14px] lg:gap-1.5 lg:px-2.5 2xl:gap-2 2xl:px-3 font-medium whitespace-nowrap transition-colors focus-visible:-outline-offset-2 [&_svg]:shrink-0',
                  on ? 'bg-linear-100 from-active to-active-to font-semibold text-on-active' : 'text-ink-600 hover:bg-soft hover:text-ink-950',
                )}
              >
                {tab.icon}
                {tab.label}
                {!!tab.count && <span className="text-xs font-semibold tabular-nums opacity-75">{tab.count > 999 ? '999+' : tab.count}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
      {isCut && (
        <div className="shrink-0 border-l border-line px-1.5 lg:hidden">
          <Dropdown
            align="end"
            label={`All ${label}`}
            triggerClass="flex h-10 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-brand-700 hover:bg-brand-50"
            trigger={
              <>
                All <ChevronDown size={15} aria-hidden />
              </>
            }
            items={tabs.map((tab) => ({ key: tab.key, label: tab.label, href: tab.href, checked: tab.key === active }))}
            menuClass="w-64 max-h-[70vh]!"
          />
        </div>
      )}
    </nav>
  );
}
