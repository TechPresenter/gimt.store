import type { BannerItem, DesignDoc, DesignSchema, EditTarget, FooterColumn, LandingPage, NewSection, Popup, PreviewPage, Section, SectionSchema, SectionType } from '@/types/design';
import { getPath, setPath } from './paths';

/** What the inspector can show: the targets of the preview, and the settings of a landing page ("page:{id}"). */
export type Target = EditTarget;

const LIMITS = { sections: 60, pages: 40, popups: 30 } as const;
export const isFull = (kind: keyof typeof LIMITS, count: number) => count >= LIMITS[kind];

/** Unique in practice: the server refuses ids that are used twice. */
export const newId = (prefix: string) => `${prefix.replaceAll('_', '-')}-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => (byte % 36).toString(36)).join('')}`;

export const sectionTarget = (id: string): Target => `section:${id}`;
export const popupTarget = (id: string): Target => `popup:${id}`;
export const pageTarget = (id: string): Target => `page:${id}`;
export const targetId = (target: Target) => target.slice(target.indexOf(':') + 1);

export const pageOf = (doc: DesignDoc, page: PreviewPage): LandingPage | undefined => (page.startsWith('page:') ? doc.pages.find(({ id }) => id === targetId(page)) : undefined);

export const pageName = (doc: DesignDoc, page: PreviewPage): string => (page === 'home' ? 'Homepage' : page === 'offers' ? 'Offers page' : (pageOf(doc, page)?.title ?? 'Page'));
/** Address in the shop. */
export const pagePath = (doc: DesignDoc, page: PreviewPage): string => (page === 'home' ? '/' : page === 'offers' ? '/offers' : `/p/${pageOf(doc, page)?.slug ?? ''}`);

/** Where the sections of a page are stored; null for the offers page, which has banners instead. */
export function sectionsPath(doc: DesignDoc, page: PreviewPage): string | null {
  if (page === 'home') return 'home.sections';
  const at = page === 'offers' ? -1 : doc.pages.findIndex(({ id }) => id === targetId(page));
  return at < 0 ? null : `pages.${at}.sections`;
}

/** Always the same list: a component that follows it must not see a change where there is none. */
const NO_SECTIONS: Section[] = [];
export const sectionsOf = (doc: DesignDoc, page: PreviewPage): Section[] => (page === 'home' ? doc.home.sections : pageOf(doc, page)?.sections) ?? NO_SECTIONS;

/** The page a section is on. */
export function pageWith(doc: DesignDoc, sectionId: string): PreviewPage | null {
  if (doc.home.sections.some(({ id }) => id === sectionId)) return 'home';
  const page = doc.pages.find(({ sections }) => sections.some(({ id }) => id === sectionId));
  return page ? `page:${page.id}` : null;
}

/** Path of the part a target stands for, or null when it no longer exists. */
export function targetPath(doc: DesignDoc, target: Target): string | null {
  const [kind] = target.split(':');
  const id = targetId(target);
  const at = (list: { id: string }[], path: string) => {
    const index = list.findIndex((item) => item.id === id);
    return index < 0 ? null : `${path}.${index}`;
  };
  if (kind === 'popup') return at(doc.popups, 'popups');
  if (kind === 'page') return at(doc.pages, 'pages');
  if (kind !== 'section') return target;
  const page = pageWith(doc, id);
  return page && at(sectionsOf(doc, page), sectionsPath(doc, page) ?? '');
}

/** The target and the path below it that a path of the document belongs to: "home.sections.3.settings.title" → section, "settings.title". */
export function locate(doc: DesignDoc, path: string): { page: PreviewPage | null; target: Target; field: string } {
  const keys = path.split('.');
  const below = (count: number) => keys.slice(count).join('.');
  const [part = '', index = ''] = keys;
  if (part === 'home') return { page: 'home', target: sectionTarget(doc.home.sections[Number(keys[2])]?.id ?? ''), field: below(3) };
  if (part === 'popups') return { page: null, target: popupTarget(doc.popups[Number(index)]?.id ?? ''), field: below(2) };
  if (part === 'pages') {
    const page = doc.pages[Number(index)];
    const section = keys[2] === 'sections' ? page?.sections[Number(keys[3])] : undefined;
    return { page: `page:${page?.id ?? ''}`, target: section ? sectionTarget(section.id) : pageTarget(page?.id ?? ''), field: below(section ? 4 : 2) };
  }
  return { page: part === 'offers' ? 'offers' : null, target: part, field: below(1) };
}

export const schemaOf = (schema: DesignSchema, type: SectionType): SectionSchema | undefined => schema.sections.find((section) => section.type === type);

export const sectionName = (schema: DesignSchema, section: Pick<Section, 'name' | 'type'>) => section.name || schemaOf(schema, section.type)?.label || 'Section';

/** The words a visitor sees first in a section: they tell two sections of one type apart. */
export function sectionHint(section: Section): string {
  const settings = section.settings as { title?: string | null; slides?: BannerItem[]; banners?: BannerItem[]; banner?: BannerItem; items?: { title?: string; text?: string; question?: string; name?: string }[]; tiles?: { label: string }[]; html?: string };
  const banner = settings.banner ?? settings.slides?.[0] ?? settings.banners?.[0];
  const item = settings.items?.[0];
  return (settings.title || banner?.title || item?.title || item?.question || item?.text || item?.name || settings.tiles?.map(({ label }) => label).join(', ') || settings.html?.replace(/<[^>]*>/g, ' ') || '').trim();
}

export type Timing = 'hidden' | 'planned' | 'over' | null;
/** Why visitors do not see something at the moment. `now` is the present Indian time as in the document. */
export function timing({ hidden, starts_at, ends_at }: { hidden: boolean; starts_at: string | null; ends_at: string | null }, now: string): Timing {
  if (hidden) return 'hidden';
  if (ends_at !== null && ends_at <= now) return 'over';
  return starts_at !== null && starts_at > now ? 'planned' : null;
}
export const indianNow = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 16);

export const slugOf = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');

/** An address no other page has. */
export function freeSlug(doc: DesignDoc, wanted: string, exceptId?: string): string {
  const taken = new Set(doc.pages.filter(({ id }) => id !== exceptId).map(({ slug }) => slug));
  const base = slugOf(wanted) || 'page';
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  return slug;
}

const insertAt = <T>(list: T[], index: number, item: T) => list.toSpliced(index, 0, item);

export function insertSection(doc: DesignDoc, page: PreviewPage, index: number, section: NewSection): { doc: DesignDoc; id: string } {
  const path = sectionsPath(doc, page);
  const id = newId(section.type);
  return path ? { doc: setPath(doc, path, insertAt(sectionsOf(doc, page), index, { ...section, id } as Section)), id } : { doc, id };
}

export function copySection(doc: DesignDoc, id: string, schema: DesignSchema): { doc: DesignDoc; id: string } | null {
  const page = pageWith(doc, id);
  const at = page ? sectionsOf(doc, page).findIndex((section) => section.id === id) : -1;
  const source = page && sectionsOf(doc, page)[at];
  if (!source) return null;
  const { id: _, ...copy } = source;
  return insertSection(doc, page, at + 1, { ...copy, name: `${sectionName(schema, source)} (copy)`.slice(0, 60) } as NewSection);
}

export function withoutItem(doc: DesignDoc, path: string): DesignDoc {
  const keys = path.split('.');
  const index = Number(keys.pop());
  const list = keys.join('.');
  return setPath(doc, list, (getPath(doc, list) as unknown[]).toSpliced(index, 1));
}

export function addPopup(doc: DesignDoc, popup: Omit<Popup, 'id'>): { doc: DesignDoc; id: string } {
  const id = newId('popup');
  return { doc: { ...doc, popups: [...doc.popups, { ...popup, id }] }, id };
}

export function addPage(doc: DesignDoc, page: Omit<LandingPage, 'id' | 'sections'>, sections: NewSection[]): { doc: DesignDoc; id: string } {
  const id = newId('page');
  return { doc: { ...doc, pages: [...doc.pages, { ...page, id, sections: sections.map((section) => ({ ...section, id: newId(section.type) }) as Section) }] }, id };
}

export const withoutId = <T extends { id: string }>({ id: _, ...rest }: T): Omit<T, 'id'> => rest;

export const columnName = (schema: DesignSchema, column: FooterColumn) => column.title || schema.footer_columns[column.type].label;
