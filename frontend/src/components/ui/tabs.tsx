'use client';

import { createContext, use, useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface TabsContextValue {
  value: string;
  select: (value: string) => void;
  baseId: string;
}
const TabsContext = createContext<TabsContextValue | null>(null);

function useTabs() {
  const context = use(TabsContext);
  if (!context) throw new Error('TabList and TabPanel must be inside <Tabs>');
  return context;
}

interface TabsProps {
  defaultValue: string;
  /** Pass both to control the tabs from outside. */
  value?: string;
  onChange?: (value: string) => void;
  className?: string;
  children: ReactNode;
}

export function Tabs({ defaultValue, value, onChange, className, children }: TabsProps) {
  const [own, setOwn] = useState(defaultValue);
  const baseId = useId();
  const select = (next: string) => {
    setOwn(next);
    onChange?.(next);
  };
  return (
    <TabsContext value={{ value: value ?? own, select, baseId }}>
      <div className={className}>{children}</div>
    </TabsContext>
  );
}

/** Second level of tabs in the admin panel; also for links that look like them. */
export const pagePill = (on: boolean) => cn('inline-flex min-h-9 shrink-0 items-center justify-center rounded-full border px-4 text-[13.5px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-offset-2', on ? PAGE_ON : PAGE_OFF);
const PAGE_ON = 'border-brand-600 bg-brand-600 text-on-brand';
const PAGE_OFF = 'border-line bg-surface text-ink-900 hover:border-brand-300 hover:text-brand-700';

const LOOKS = {
  /** Rounded chips, as on "Bestselling Books". */
  pill: {
    list: 'gap-3',
    tab: 'min-h-[27px] rounded-full border px-4.5 py-1 text-[13px] font-medium',
    on: 'border-brand-600 bg-brand-600 text-on-brand',
    off: 'border-line bg-soft text-ink-900 hover:border-brand-300 hover:text-brand-700',
  },
  underline: {
    list: 'gap-6 border-b border-line',
    tab: '-mb-px min-h-11 border-b-2 px-0.5 py-2.5 text-sm font-semibold',
    on: 'border-brand-600 text-brand-700',
    off: 'border-transparent text-ink-500 hover:text-ink-900',
  },
  /** Two or three ways to do the same thing, side by side over the whole width. */
  switch: {
    list: 'gap-1 rounded-xl bg-soft p-1',
    tab: 'min-h-10 flex-1 rounded-[9px] px-3 text-[13.5px] font-semibold',
    on: 'bg-surface text-brand-700 shadow-card',
    off: 'text-ink-600 hover:text-ink-900',
  },
  /** Parts of a page in the admin panel; onto a second line where they do not fit. */
  page: { list: 'flex-wrap gap-2', tab: 'min-h-9 rounded-full border px-4 text-[13.5px] font-semibold', on: PAGE_ON, off: PAGE_OFF },
} as const;

interface TabListProps {
  label: string;
  tabs: { value: string; label: ReactNode; count?: number }[];
  look?: keyof typeof LOOKS;
  className?: string;
}

export function TabList({ label, tabs, look = 'pill', className }: TabListProps) {
  const { value, select, baseId } = useTabs();
  const style = LOOKS[look];

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const at = tabs.findIndex((t) => t.value === value);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const tab = tabs.at(next % tabs.length);
    if (!tab) return;
    select(tab.value);
    document.getElementById(`${baseId}-tab-${tab.value}`)?.focus();
  }

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cn('scrollbar-none flex overflow-x-auto', style.list, className)}>
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            id={`${baseId}-tab-${tab.value}`}
            aria-selected={selected}
            aria-controls={`${baseId}-panel-${tab.value}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => select(tab.value)}
            className={cn('shrink-0 whitespace-nowrap transition-colors focus-visible:-outline-offset-2', style.tab, selected ? style.on : style.off)}
          >
            {tab.label}
            {tab.count !== undefined && <span className="ml-1.5 text-xs opacity-75">{tab.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Hidden panels stay in the HTML so their links are crawlable; lazy images inside do not load until shown. */
export function TabPanel({ value, className, children }: { value: string; className?: string; children: ReactNode }) {
  const tabs = useTabs();
  return (
    <div role="tabpanel" id={`${tabs.baseId}-panel-${value}`} aria-labelledby={`${tabs.baseId}-tab-${value}`} hidden={tabs.value !== value} className={className}>
      {children}
    </div>
  );
}
