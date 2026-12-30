import type { DesignDoc, DesignSchema, FieldSchema, FooterColumn, LandingPage, Popup, PreviewPage, Section } from '@/types/design';
import { columnName, pageTarget, popupTarget, sectionName, sectionTarget, type Target } from './document';
import { getPath, isSame } from './paths';

export interface ChangeLine {
  text: string;
  /** Before and after, for a changed colour. */
  colors?: [string | null, string | null];
}
/** What changed in one part of the design, in words for the publish dialog. */
export interface ChangeGroup {
  title: string;
  /** Leads to the part; null when it was deleted. */
  target: Target | null;
  page: PreviewPage | null;
  lines: ChangeLine[];
}

type Row = Record<string, unknown>;
const line = (text: string): ChangeLine => ({ text });
const quote = (text: string) => `“${text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text}”`;
const listed = (names: string[]) => (names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', '));
const isShown = (field: FieldSchema, value: Row) => !field.when || field.when.in.includes(value[field.when.key] as string);

function describeField(field: FieldSchema, before: unknown, after: unknown): ChangeLine[] {
  const inside = (lines: ChangeLine[]) => lines.map(({ text, ...rest }) => ({ ...rest, text: `${field.label} › ${text}` }));
  switch (field.type) {
    case 'group':
      if (!before || !after) return [line(`${field.label}: ${after ? 'added' : 'removed'}`)];
      return inside(describeFields(field.fields ?? [], before as Row, after as Row));
    case 'list':
      return inside(describeList(before as Row[], after as Row[], (item) => String(item[field.title_key ?? ''] || 'an entry'), (a, b) => describeFields(field.fields ?? [], a, b)));
    case 'color':
      return [{ text: field.label, colors: [before as string | null, after as string | null] }];
    case 'toggle':
      return [line(`${field.label}: ${after ? 'on' : 'off'}`)];
    case 'select':
      return [line(`${field.label}: ${field.options?.find(({ value }) => value === after)?.label ?? 'as designed'}`)];
    case 'number':
    case 'range':
      return [line(`${field.label}: ${after === null ? 'as designed' : `${String(after)}${field.unit ? ` ${field.unit}` : ''}`}`)];
    case 'text':
    case 'textarea':
      return [line(after ? `${field.label}: ${quote(String(after))}` : `${field.label}: removed`)];
    case 'link_button': {
      const button = after as { label: string; url: string } | null;
      return [line(button ? `${field.label}: ${quote(button.label)} to ${button.url}` : `${field.label}: removed`)];
    }
    default:
      return [line(field.label)];
  }
}

function describeFields(fields: FieldSchema[], before: Row, after: Row): ChangeLine[] {
  return fields.filter((field) => isShown(field, after) && !isSame(before[field.key], after[field.key])).flatMap((field) => describeField(field, before[field.key], after[field.key]));
}

/** Entries with an id that were added, removed, changed or put into a new order. */
function describeList<T extends Row>(before: T[], after: T[], nameOf: (item: T) => string, changesOf: (before: T, after: T) => ChangeLine[]): ChangeLine[] {
  const old = new Map(before.map((item) => [item.id, item]));
  const kept = new Set(after.map(({ id }) => id));
  const added = after.filter(({ id }) => !old.has(id));
  const removed = before.filter(({ id }) => !kept.has(id));
  const changed = after.flatMap((item) => {
    const earlier = old.get(item.id);
    return earlier && !isSame(earlier, item) ? changesOf(earlier, item).map(({ text, ...rest }) => ({ ...rest, text: `${quote(nameOf(item))}: ${text}` })) : [];
  });
  const order = (items: T[], other: { has: (id: unknown) => boolean }) => items.map(({ id }) => id).filter((id) => other.has(id)).join(' ');
  return [
    ...(added.length ? [line(`Added ${listed(added.map(nameOf).map(quote))}`)] : []),
    ...(removed.length ? [line(`Removed ${listed(removed.map(nameOf).map(quote))}`)] : []),
    ...(order(before, kept) === order(after, old) ? [] : [line('New order')]),
    ...changed,
  ];
}

/** Everything the editor lets the owner change in a section. */
function describeSection(schema: DesignSchema, before: Section, after: Section): ChangeLine[] {
  return [
    ...describeFields(schema.section_base, before as unknown as Row, after as unknown as Row),
    ...describeFields(schema.sections.find(({ type }) => type === after.type)?.fields ?? [], before.settings as unknown as Row, after.settings as unknown as Row),
    ...describeFields(schema.section_style, before.style as unknown as Row, after.style as unknown as Row),
  ];
}

function describeSections(schema: DesignSchema, page: PreviewPage, pageName: string, before: Section[], after: Section[]): ChangeGroup[] {
  const old = new Map(before.map((section) => [section.id, section]));
  const nameOf = (section: Row) => sectionName(schema, section as unknown as Section);
  const list = describeList(before as unknown as Row[], after as unknown as Row[], nameOf, () => []);
  const changed = after.flatMap((section): ChangeGroup[] => {
    const earlier = old.get(section.id);
    const lines = earlier && !isSame(earlier, section) ? describeSection(schema, earlier, section) : [];
    return lines.length ? [{ title: `${pageName}: ${sectionName(schema, section)}`, target: sectionTarget(section.id), page, lines }] : [];
  });
  return [...(list.length ? [{ title: `${pageName}: sections`, target: null, page, lines: list }] : []), ...changed];
}

function describePages(schema: DesignSchema, before: LandingPage[], after: LandingPage[]): ChangeGroup[] {
  const old = new Map(before.map((page) => [page.id, page]));
  const kept = new Set(after.map(({ id }) => id));
  return [
    ...after.flatMap((page): ChangeGroup[] => {
      const earlier = old.get(page.id);
      const target = pageTarget(page.id);
      const key: PreviewPage = `page:${page.id}`;
      if (!earlier) return [{ title: `Page ${quote(page.title)}`, target, page: key, lines: [line(page.active ? `New page at /p/${page.slug}` : 'New page, not online yet')] }];
      const lines = describeFields(schema.page, earlier as unknown as Row, page as unknown as Row);
      if (earlier.slug !== page.slug && earlier.active && page.active) lines.push(line(`Visitors of /p/${earlier.slug} are led to the new address`));
      return [...(lines.length ? [{ title: `Page ${quote(page.title)}`, target, page: key, lines }] : []), ...describeSections(schema, key, page.title, earlier.sections, page.sections)];
    }),
    ...before.filter(({ id }) => !kept.has(id)).map((page) => ({ title: `Page ${quote(page.title)}`, target: null, page: null, lines: [line(`Deleted. /p/${page.slug} no longer opens`)] })),
  ];
}

function describePopups(schema: DesignSchema, before: Popup[], after: Popup[]): ChangeGroup[] {
  const old = new Map(before.map((popup) => [popup.id, popup]));
  const kept = new Set(after.map(({ id }) => id));
  return [
    ...after.flatMap((popup): ChangeGroup[] => {
      const earlier = old.get(popup.id);
      const lines = earlier ? describeFields(schema.popup.fields, earlier as unknown as Row, popup as unknown as Row) : [line(popup.active ? 'New popup, switched on' : 'New popup, switched off')];
      return lines.length ? [{ title: `Popup ${quote(popup.name)}`, target: popupTarget(popup.id), page: null, lines }] : [];
    }),
    ...before.filter(({ id }) => !kept.has(id)).map((popup) => ({ title: `Popup ${quote(popup.name)}`, target: null, page: null, lines: [line('Deleted')] })),
  ];
}

function describeFooter(schema: DesignSchema, before: DesignDoc['footer'], after: DesignDoc['footer']): ChangeLine[] {
  const fields = schema.footer.filter(({ key }) => key !== 'columns');
  const columns = describeList(before.columns as unknown as Row[], after.columns as unknown as Row[], (column) => columnName(schema, column as unknown as FooterColumn), (a, b) =>
    describeFields(schema.footer_columns[b.type as FooterColumn['type']].fields, a, b),
  );
  return [...describeFields(fields, before as unknown as Row, after as unknown as Row), ...columns.map(({ text, ...rest }) => ({ ...rest, text: `Columns › ${text}` }))];
}

function describeHindi(before: DesignDoc['hi'], after: DesignDoc['hi']): ChangeLine[] {
  const count = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((text) => before[text] !== after[text]).length;
  return count ? [line(count === 1 ? 'One text' : `${count} texts`)] : [];
}

/** The difference between the design in the shop and the draft, part by part. */
export function describeChanges(schema: DesignSchema, before: DesignDoc, after: DesignDoc): ChangeGroup[] {
  const part = (title: string, key: 'theme' | 'header' | 'floating' | 'offers', page: PreviewPage | null = null): ChangeGroup => ({
    title, target: key, page, lines: describeFields(schema[key], getPath(before, key) as Row, getPath(after, key) as Row),
  });
  return [
    part('Theme', 'theme'),
    part('Header', 'header'),
    { title: 'Footer', target: 'footer', page: null, lines: describeFooter(schema, before.footer, after.footer) },
    part('Floating elements', 'floating'),
    ...describeSections(schema, 'home', 'Homepage', before.home.sections, after.home.sections),
    part('Offers page', 'offers', 'offers'),
    ...describePages(schema, before.pages, after.pages),
    ...describePopups(schema, before.popups, after.popups),
    { title: 'Hindi texts', target: null, page: null, lines: describeHindi(before.hi, after.hi) },
  ].filter(({ lines }) => lines.length > 0);
}
