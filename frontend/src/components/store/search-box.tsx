'use client';

import { History, LoaderCircle, Search, TrendingUp, UserRound, X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useId, useMemo, useRef, useState, useTransition, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import type { SearchSuggest } from '@/types/api';
import { useFeature, useFeatureHere } from '@/components/providers/features';
import { MediaImage } from '@/components/ui/media-image';
import { api, isAbort } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { inr } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { readStored, writeStored } from '@/lib/storage';
import { routes } from '@/lib/urls';

const RECENT_KEY = 'gimt_searches';
const MAX_RECENT = 6;
const DEBOUNCE_MS = 180;

interface Option {
  id: string;
  href: string;
  /** Text to remember as a recent search. */
  term?: string;
  content: ReactNode;
}
interface Group {
  title: string;
  options: Option[];
  onClear?: () => void;
}

/** Keeps the field in step with /search?q=. Apart so that useSearchParams does not make every page dynamic. */
function SyncQuery({ onQuery }: { onQuery: (q: string) => void }) {
  const q = useSearchParams().get('q') ?? '';
  useEffect(() => onQuery(q), [q, onQuery]);
  return null;
}

interface SearchBoxProps {
  placeholder?: string;
  /** Replaces what visitors search most. */
  popular?: string[];
  className?: string;
}
const NONE: string[] = [];

/** Search field with live suggestions. Follows the ARIA combobox pattern: arrows move, Enter opens, Escape closes. */
export function SearchBox({ placeholder, popular = NONE, className }: SearchBoxProps) {
  const t = useT();
  const router = useRouter();
  const id = useId();
  const root = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const [result, setResult] = useState<{ q: string; data: SearchSuggest } | null>(null);
  const [busy, setBusy] = useState(false);
  const [navigating, startNavigation] = useTransition();
  const canSearch = useFeature('search').isOn;
  const canSuggest = useFeatureHere('search_suggestions');

  const q = query.trim();
  const data = result?.data;
  const fresh = result?.q === q;

  useEffect(() => {
    if (!open || fresh) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        setResult({ q, data: await api.get<SearchSuggest>('/search/suggest', { query: { q }, signal: controller.signal }) });
      } catch (error) {
        // Suggestions are optional: Enter still runs the full search.
        if (!isAbort(error)) setResult({ q, data: { products: [], categories: [], authors: [], brands: [], popular: [] } });
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }, q ? DEBOUNCE_MS : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, open, fresh]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const groups = useMemo<Group[]>(() => {
    const line = (icon: ReactNode, text: string) => (
      <>
        <span className="text-ink-500">{icon}</span>
        <span className="min-w-0 flex-1 truncate">{text}</span>
      </>
    );
    const words = (list: string[], prefix: string, icon: ReactNode) =>
      list.map((term) => ({ id: `${prefix}-${term}`, href: routes.search(term), term, content: line(icon, term) }));

    const list: Group[] = q
      ? [
          {
            title: t('search.categories'),
            options: (data?.categories ?? []).map((c) => ({ id: `c-${c.url}`, href: c.url, content: line(<Search size={16} />, c.name) })),
          },
          {
            title: t('search.products'),
            options: (data?.products ?? []).map((p) => ({
              id: `p-${p.id}`,
              href: routes.product(p.slug),
              term: q,
              content: (
                <>
                  <MediaImage src={p.image} alt="" width={40} height={40} className="size-10 shrink-0 rounded-md object-contain" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.name}</span>
                    {p.authors.length > 0 && <span className="block truncate text-xs text-ink-500">{p.authors.join(', ')}</span>}
                  </span>
                  <span className="shrink-0 text-[13px] font-bold text-ink-950">{inr(p.price)}</span>
                </>
              ),
            })),
          },
          {
            title: t('search.authors'),
            options: (data?.authors ?? []).map((a) => ({ id: `a-${a.slug}`, href: routes.author(a.slug), content: line(<UserRound size={16} />, a.name) })),
          },
          {
            title: t('search.publishers'),
            options: (data?.brands ?? []).map((b) => ({ id: `b-${b.slug}`, href: routes.brand(b.slug), content: line(<Search size={16} />, b.name) })),
          },
        ]
      : [
          {
            title: t('search.recent'),
            options: words(recent, 'r', <History size={16} />),
            onClear: () => {
              writeStored(RECENT_KEY, null);
              setRecent([]);
              input.current?.focus();
            },
          },
          { title: t('search.popular'), options: words(popular.length ? popular : (data?.popular ?? []), 'w', <TrendingUp size={16} />) },
        ];
    return list.filter((g) => g.options.length);
  }, [q, data, popular, recent, t]);

  const options = groups.flatMap((g) => g.options);
  const activeOption = options[active];

  function show() {
    if (open || !canSuggest) return;
    setRecent(readStored<string[]>(RECENT_KEY, []));
    setActive(-1);
    setOpen(true);
  }

  function go(href: string, term?: string) {
    if (term) writeStored(RECENT_KEY, [term, ...readStored<string[]>(RECENT_KEY, []).filter((r) => r.toLowerCase() !== term.toLowerCase())].slice(0, MAX_RECENT));
    setOpen(false);
    input.current?.blur();
    startNavigation(() => router.push(href));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (activeOption) go(activeOption.href, activeOption.term);
    else if (q) go(routes.search(q), q);
    else input.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (!open) return setQuery('');
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return show();
      if (!options.length) return;
      // -1 is the field itself, so moving past either end returns to the typed text.
      const span = options.length + 1;
      const next = ((active + 1 + (e.key === 'ArrowDown' ? 1 : -1) + span) % span) - 1;
      setActive(next);
      document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' });
    }
  }

  if (!canSearch) return null;
  let index = -1;
  const panel = open && (options.length > 0 || (q !== '' && fresh));
  return (
    <form
      ref={root}
      role="search"
      action={routes.search('').split('?')[0]}
      onSubmit={onSubmit}
      onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
      className={cn('relative', className)}
    >
      <Suspense>
        <SyncQuery onQuery={setQuery} />
      </Suspense>
      <div className="flex h-11 overflow-hidden rounded-(--radius-search,9999px) border border-(color:--p-cfcde0,#cfcde0) bg-soft transition-colors focus-within:border-brand-500 focus-within:ring-3 focus-within:ring-brand-500/15 lg:h-9">
        <input
          ref={input}
          type="search"
          name="q"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(-1);
            show();
          }}
          onFocus={show}
          onKeyDown={onKeyDown}
          aria-label={t('header.searchButton')}
          {...(canSuggest && { role: 'combobox', 'aria-expanded': panel, 'aria-controls': `${id}-list`, 'aria-autocomplete': 'list', 'aria-activedescendant': activeOption ? `${id}-${active}` : undefined })}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={120}
          placeholder={placeholder ? t.text(placeholder) : t('header.search')}
          className="min-w-0 flex-1 bg-transparent pl-4 text-base text-ink-900 outline-none placeholder:text-ink-600 md:text-[13px] [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label={t('search.clear')}
            onClick={() => {
              setQuery('');
              input.current?.focus();
            }}
            className="flex w-9 items-center justify-center text-ink-500 hover:text-brand-700"
          >
            <X size={16} />
          </button>
        )}
        <button type="submit" aria-label={t('header.searchButton')} className="flex w-14 items-center justify-center bg-linear-to-r from-search-from to-search-to text-btn-ink shadow-[inset_1.5px_0_var(--btn-ring,transparent)] transition hover:brightness-110 lg:w-[63px]">
          {(busy && q) || navigating ? <LoaderCircle size={20} className="animate-spin" /> : <Search size={20} />}
        </button>
      </div>

      {panel && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 max-h-[min(70dvh,520px)] animate-fade-up overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface p-2 shadow-pop">
          <div id={`${id}-list`} role="listbox" aria-label={t('header.searchButton')}>
            {groups.map((group) => (
              <div key={group.title} role="group" aria-label={group.title} className="pb-1">
                <div role="presentation" className="flex items-center justify-between px-3 pt-2 pb-1 text-xs font-semibold text-ink-500">
                  {group.title}
                  {group.onClear && (
                    <button type="button" tabIndex={-1} onClick={group.onClear} className="rounded px-1.5 py-0.5 font-medium text-brand-700 hover:bg-brand-50">
                      {t('search.clear')}
                    </button>
                  )}
                </div>
                {group.options.map((option) => {
                  index++;
                  const at = index;
                  return (
                    <a
                      key={option.id}
                      id={`${id}-${at}`}
                      role="option"
                      aria-selected={at === active}
                      tabIndex={-1}
                      href={option.href}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                        e.preventDefault();
                        go(option.href, option.term);
                      }}
                      onMouseMove={() => active !== at && setActive(at)}
                      className={cn('flex min-h-10 items-center gap-3 rounded-lg px-3 py-1.5 text-sm text-ink-900', at === active && 'bg-brand-50 text-brand-700')}
                    >
                      {option.content}
                    </a>
                  );
                })}
              </div>
            ))}
          </div>
          {q && !options.length && <p className="px-3 py-4 text-sm text-ink-500">{t('search.none')}</p>}
          {q && options.length > 0 && (
            <button type="submit" onClick={() => setActive(-1)} tabIndex={-1} className="mt-1 flex min-h-10 w-full items-center gap-3 rounded-lg border-t border-line px-3 text-left text-sm font-semibold text-brand-700 hover:bg-brand-50">
              <Search size={16} aria-hidden />
              <span className="truncate">{t('search.all', { q })}</span>
            </button>
          )}
        </div>
      )}
    </form>
  );
}
