'use client';

import { ArrowRight, CornerDownLeft, Package, Plus, Search, ShoppingCart, UserRound } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Spinner } from '@/components/ui/spinner';
import { OTHER_PAGES, visibleCreate, visibleNav } from '@/lib/admin/nav';
import { useAdmin } from '@/lib/admin/session';
import { useAdminData } from '@/lib/admin/use-admin-data';
import { useLeave } from '@/lib/admin/use-unsaved-warning';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/format';
import { readablePhone } from '@/lib/phone';
import type { AdminSearchResult } from '@/types/admin';
import { ProductLine } from '../kit/entity-picker';
import { StatusPill } from '../kit/status-pill';

interface Entry {
  /** Page it opens. */
  href: string;
  group: string;
  icon?: ReactNode;
  title: ReactNode;
  note?: ReactNode;
}

const RECENT = 'admin:recent-pages';
const MOST_PAGES = 7;

function recentPages(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENT) ?? '[]');
    return Array.isArray(list) ? list.filter((one) => typeof one === 'string') : [];
  } catch {
    return [];
  }
}

/** Higher = better match; 0 = none. Every word has to be found somewhere. */
function score(words: string[], label: string, group: string, help: string, others = ''): number {
  let sum = 0;
  for (const word of words) {
    const [name, section, text, other] = [label, group, help, ` ${others}`].map((part) => part.toLowerCase());
    const found = name!.startsWith(word) ? 8 : name!.includes(` ${word}`) ? 6 : name!.includes(word) ? 4 : section!.includes(word) ? 3 : other!.includes(` ${word}`) ? 2 : word.length > 2 && text!.includes(word) ? 1 : 0;
    if (!found) return 0;
    sum += found;
  }
  return sum;
}

/** Search over the whole panel: pages, new things, orders, products and customers. Opens with Ctrl K, ⌘ K or "/". */
export function CommandPalette({ open, onOpen, onClose }: { open: boolean; onOpen: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const command = e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey;
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !(e.target as HTMLElement).closest('input, textarea, select, dialog, [contenteditable=true]');
      // Another window is open: it comes first.
      if ((!command && !slash) || document.querySelector('dialog[open]')) return;
      e.preventDefault();
      onOpen();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onOpen]);
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open) dialog?.close();
  }, [open]);

  return (
    <dialog ref={ref} aria-label="Search the admin panel" className="overlay open:flex items-start justify-center px-3 pt-[max(0.75rem,11vh)] pb-3" onClose={onClose} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div data-panel className="flex max-h-[min(36rem,80dvh)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-pop">
        {open && <Finder onClose={onClose} />}
      </div>
    </dialog>
  );
}

function Finder({ onClose }: { onClose: () => void }) {
  const leave = useLeave();
  const { user } = useAdmin();
  const list = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [settled, setSettled] = useState('');
  const [at, setAt] = useState(0);
  /** Enter was pressed before the answer was there. */
  const [entered, setEntered] = useState(false);
  const text = query.trim();

  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), 220);
    return () => clearTimeout(timer);
  }, [text]);
  const { data, error, loading } = useAdminData<AdminSearchResult>(settled.length > 1 ? '/search' : null, { q: settled });
  const waiting = text.length > 1 && (loading || settled !== text);

  const groups = visibleNav(user.permissions);
  const pages = [...groups.flatMap((group) => group.items.map((item) => ({ item, group: group.label }))), ...OTHER_PAGES.map((item) => ({ item, group: item.label }))];
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const pageEntry = ({ item: { href, icon: Icon, label }, group }: (typeof pages)[number], title: string): Entry => ({ href, group: title, icon: <Icon size={18} />, title: label, note: group === label ? undefined : group });
  const make = visibleCreate(user.permissions).filter(({ label }) => !words.length || score(words, label, 'new add create', ''));

  const entries: Entry[] = [];
  if (!words.length) {
    const recent = recentPages().flatMap((href) => pages.find(({ item }) => item.href === href) ?? []);
    entries.push(...recent.map((page) => pageEntry(page, 'Opened last')));
  } else {
    const found = pages.map((page) => ({ page, points: score(words, page.item.label, page.group, page.item.help, page.item.words) })).filter(({ points }) => points);
    entries.push(...found.sort((a, b) => b.points - a.points).slice(0, MOST_PAGES).map(({ page }) => pageEntry(page, 'Pages')));
  }
  entries.push(...make.map(({ href, icon: Icon, label }) => ({ href, group: 'Create', icon: <Icon size={18} />, title: `New ${label.charAt(0).toLowerCase()}${label.slice(1)}`, note: <Plus size={15} aria-hidden /> })));
  if (!words.length) entries.push(...groups.map((group) => ({ href: group.items[0]!.href, group: 'Go to', icon: <group.icon size={18} />, title: group.label })));

  // From here on rows of the server; until the next answer they belong to the text before.
  const own = entries.length;
  if (data && !error && text.length > 1) {
    const all = (path: string, name: string): Entry => ({ href: `${path}?q=${encodeURIComponent(text)}`, group: name, icon: <ArrowRight size={18} />, title: `All ${name.toLowerCase()} with “${text}”` });
    if (data.orders.length) {
      entries.push(
        ...data.orders.map((order) => ({
          href: `/admin/orders/${order.id}`,
          group: 'Orders',
          icon: <ShoppingCart size={18} />,
          title: (
            <span className="flex items-center gap-2.5">
              <span className="shrink-0 font-semibold">#{order.order_number}</span>
              <span className="truncate">{order.customer}</span>
            </span>
          ),
          note: (
            <span className="flex items-center gap-2.5">
              <span className="max-sm:hidden">{inr(order.grand_total)}</span>
              <StatusPill set="order" value={order.status} />
            </span>
          ),
        })),
        all('/admin/orders', 'Orders'),
      );
    }
    if (data.products.length) {
      entries.push(...data.products.map((product) => ({ href: `/admin/products/${product.id}`, group: 'Products', title: <ProductLine name={product.name} image={product.image} sku={[product.sku, product.isbn13].filter(Boolean).join(' · ')} /> })), all('/admin/products', 'Products'));
    }
    if (data.customers.length) {
      entries.push(...data.customers.map((customer) => ({ href: `/admin/customers/${customer.id}`, group: 'Customers', icon: <UserRound size={18} />, title: customer.name, note: customer.email || (customer.phone && readablePhone(customer.phone)) })), all('/admin/customers', 'Customers'));
    }
  }
  const active = Math.min(at, entries.length - 1);

  function pick({ href }: Entry) {
    const page = pages.find(({ item }) => item.href === href)?.item.href;
    if (page) {
      try {
        localStorage.setItem(RECENT, JSON.stringify([page, ...recentPages().filter((one) => one !== page)].slice(0, 4)));
      } catch {
        // Without storage there is no list of pages opened last.
      }
    }
    onClose();
    void leave(href);
  }
  useEffect(() => {
    if (!entered || waiting) return;
    setEntered(false);
    if (entries[0]) pick(entries[0]);
  });
  function move(to: number) {
    setAt(to);
    list.current?.querySelector(`[data-at="${to}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  function onKeyDown(e: KeyboardEvent) {
    const last = entries.length - 1;
    const next = { ArrowDown: active >= last ? 0 : active + 1, ArrowUp: active <= 0 ? last : active - 1 }[e.key];
    if (next !== undefined && last >= 0) {
      e.preventDefault();
      move(next);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (waiting && !own && !at) setEntered(true);
      else if (entries[active]) pick(entries[active]);
    }
  }

  return (
    <>
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-4.5">
        <Search size={20} aria-hidden className="shrink-0 text-ink-500" />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-label="Search pages, orders, products and customers"
          aria-expanded
          aria-controls="palette-list"
          aria-activedescendant={entries[active] ? `palette-${active}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          placeholder="Search pages, orders, products, customers, ISBN…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setAt(0);
            setEntered(false);
          }}
          onKeyDown={onKeyDown}
          className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink-950 outline-none placeholder:text-ink-500"
        />
        {waiting && <Spinner />}
        <button type="button" onClick={onClose} className="shrink-0 rounded-md border border-line bg-soft px-2 py-1 text-xs font-semibold text-ink-600 hover:text-ink-950">
          Esc
        </button>
      </div>
      <div ref={list} id="palette-list" role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {entries.map((entry, i) => (
          <div key={`${entry.group}${entry.href}`} role="presentation">
            {entry.group !== entries[i - 1]?.group && (
              <p role="presentation" className="px-3 pt-3 pb-1.5 text-xs font-semibold text-ink-500 first:pt-1.5">
                {entry.group}
              </p>
            )}
            <div
              id={`palette-${i}`}
              data-at={i}
              role="option"
              aria-selected={i === active}
              onMouseMove={() => i !== active && setAt(i)}
              onClick={() => pick(entry)}
              className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 text-sm text-ink-950', i === active && 'bg-brand-50', waiting && i >= own && 'opacity-60')}
            >
              {entry.icon && (
                <span aria-hidden className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', i === active ? 'bg-surface text-brand-700 shadow-card' : 'bg-tile-7 text-ink-600')}>
                  {entry.icon}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate font-medium">{entry.title}</span>
              {entry.note && <span className="max-w-[45%] shrink-0 truncate text-[13px] text-ink-500">{entry.note}</span>}
              {i === active && <CornerDownLeft size={15} aria-hidden className="shrink-0 text-ink-500 max-sm:hidden" />}
            </div>
          </div>
        ))}
        {!entries.length && !waiting && (
          <p role="status" className="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm">
            <Package size={26} aria-hidden className="text-ink-500/60" />
            Nothing found for “{text}”
          </p>
        )}
      </div>
      <p aria-hidden className="flex shrink-0 items-center gap-4 border-t border-line bg-soft px-4.5 py-2.5 text-xs text-ink-600 max-sm:hidden">
        <span>↑ ↓ to move</span>
        <span>Enter to open</span>
        <span className="ml-auto">Ctrl K from any page</span>
      </p>
    </>
  );
}
