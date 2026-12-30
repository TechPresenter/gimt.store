import type { DesignDoc, EditTarget, PreviewPage, ResolvedSection, Section, SectionData } from '@/types/design';
import { fillLinks, type Tokens } from '@/lib/design/text';

const NO_DATA: SectionData = {};

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object';

/** The text at a path below an edited part, as typed by the owner. */
export function rawText(doc: DesignDoc, target: EditTarget, field: string): string | null {
  const id = target.slice(target.indexOf(':') + 1);
  const byId = (list: { id: string }[]) => list.find((item) => item.id === id);
  const part = target.startsWith('section:')
    ? byId([doc.home, ...doc.pages].flatMap(({ sections }) => sections))
    : target.startsWith('popup:')
      ? byId(doc.popups)
      : (doc as unknown as Record<string, unknown>)[target];
  const value = field.split('.').reduce<unknown>((at, key) => (isObject(at) ? at[key] : undefined), part);
  return typeof value === 'string' ? value : null;
}

/** Everything is on show while it is edited, whatever its dates say. */
function withoutDates<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item: unknown) => withoutDates(item)) as T;
  if (!isObject(value)) return value;
  const copy = Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutDates(item)]));
  return ('starts_at' in copy ? { ...copy, starts_at: null, ends_at: null } : copy) as T;
}

export const sectionsOf = (doc: DesignDoc, page: PreviewPage): Section[] => (page === 'home' ? doc.home.sections : (doc.pages.find(({ id }) => `page:${id}` === page)?.sections ?? []));

/** The visible sections with their products. A section that did not change is the same object as before. */
export function resolver(tokens: Tokens) {
  const known = new WeakMap<Section, ResolvedSection>();
  return (sections: Section[], data: Record<string, SectionData>): ResolvedSection[] =>
    sections
      .filter(({ hidden }) => !hidden)
      .map((section) => {
        const old = known.get(section);
        const found = data[section.id] ?? NO_DATA;
        if (old?.data === found) return old;
        const resolved = { ...fillLinks(withoutDates(section), tokens), data: found } as ResolvedSection;
        known.set(section, resolved);
        return resolved;
      });
}

export const offersOf = (doc: DesignDoc) => withoutDates(doc.offers);

/** The new value with the unchanged parts of the old one, so that React leaves them alone. */
export function share<T>(old: T, next: T): T {
  if (Object.is(old, next)) return old;
  if (!isObject(old) || !isObject(next) || Array.isArray(old) !== Array.isArray(next)) return next;
  const before = old as Record<string, unknown>;
  const after = next as Record<string, unknown>;
  const keys = Object.keys(after);
  let same = keys.length === Object.keys(before).length;
  const merged: Record<string, unknown> | unknown[] = Array.isArray(next) ? [] : {};
  for (const key of keys) {
    const value = share(before[key], after[key]);
    if (value !== before[key] || !(key in before)) same = false;
    (merged as Record<string, unknown>)[key] = value;
  }
  return (same ? old : merged) as T;
}
