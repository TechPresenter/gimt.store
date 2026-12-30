'use client';

import { createContext, use, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import type { SiteBootstrap } from '@/types/api';
import { wholeWords } from '@/components/ui/whole-words';
import { api } from '@/lib/api-client';
import { fillTokens, type Tokens } from '@/lib/design/text';
import { en, type MessageKey } from './en';

export type { MessageKey };
export type Lang = 'en' | 'hi';
type Vars = Record<string, string | number>;

const STORAGE_KEY = 'gimt_lang';
const listeners = new Set<() => void>();
// Hindi is fetched only when chosen, so English visitors never download it.
let hindi: typeof import('./hi') | null = null;
/** Translations from the design document, by their English text. */
let own: Record<string, string> | null = null;
let lang: Lang = 'en';
let started = false;

const emit = () => listeners.forEach((fn) => fn());

async function apply(next: Lang) {
  if (next === 'hi') {
    const site = own ? null : api.get<SiteBootstrap>('/site').catch(() => null);
    hindi ??= await import('./hi');
    own ??= (await site)?.design.hi ?? null;
  }
  lang = next;
  document.documentElement.lang = next === 'hi' ? 'hi' : 'en-IN';
  emit();
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  if (!started) {
    started = true;
    try {
      if (localStorage.getItem(STORAGE_KEY) === 'hi') void apply('hi');
    } catch {
      // Storage blocked: stay in English.
    }
  }
  return () => listeners.delete(fn);
}

export function setLang(next: Lang) {
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // The choice still applies until the page is closed.
  }
  void apply(next);
}

/** For the preview of the visual editor, which has the dictionary of the draft. */
export function setOwnHindi(words: Record<string, string>) {
  own = words;
  emit();
}

/** Visitors may choose. Without the choice the shop is in English, also for those who chose Hindi before. */
const ChoiceContext = createContext(true);
const never = () => () => {};
export function useLang(): Lang {
  const canChoose = use(ChoiceContext);
  return useSyncExternalStore(canChoose ? subscribe : never, () => (canChoose ? lang : 'en'), () => 'en');
}
const useOwnHindi = () => useSyncExternalStore(use(ChoiceContext) ? subscribe : never, () => own, () => null);

const TokensContext = createContext<Partial<Tokens>>({});
/** Makes the values for words in braces, such as {support_phone}, known to every text below. */
export const TokensProvider = ({ tokens, canChoose, children }: { tokens: Tokens; canChoose: boolean; children: ReactNode }) => (
  <ChoiceContext value={canChoose}>
    <TokensContext value={tokens}>{children}</TokensContext>
  </ChoiceContext>
);

const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (match, name: string) => String(vars[name] ?? match)) : text);

export interface Translate {
  (key: MessageKey, vars?: Vars): string;
  /** Hindi for an API name by slug; the English text otherwise. */
  nameOf: (slug: string, english: string) => string;
  /** A text of the design document: translated, words in braces filled in. */
  text: (english: string) => string;
}

export function useT(): Translate {
  const current = useLang();
  const typed = useOwnHindi();
  const tokens = use(TokensContext);
  return useMemo(() => {
    const words = current === 'hi' ? hindi : null;
    const mine = words ? typed : null;
    const translate = (key: MessageKey, vars?: Vars) => fill(words?.hi[key] ?? en[key], vars);
    return Object.assign(translate, {
      nameOf: (slug: string, english: string) => mine?.[english] ?? words?.hiNames[slug] ?? english,
      text: (english: string) => fillTokens(mine?.[english] ?? words?.hiTexts[english] ?? english, tokens),
    });
  }, [current, typed, tokens]);
}

/** Translated text inside a server component: <T k="nav.offers" /> */
export function T({ k, vars }: { k: MessageKey; vars?: Vars }) {
  return useT()(k, vars);
}

/** Translated API name: <TName slug={category.slug}>{category.name}</TName> */
export function TName({ slug, children }: { slug: string; children: string }) {
  return <span>{wholeWords(useT().nameOf(slug, children))}</span>;
}

/** A text of the design document. `field` is its path below the edited part, for editing in place: "settings.title". */
export function Tx({ field, children }: { field?: string; children: string }) {
  const text = useT().text(children);
  return field ? <span data-field={field}>{text}</span> : text;
}
