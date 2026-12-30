import type { DesignDoc, DesignSchema, FieldSchema, SectionType } from '@/types/design';
import { schemaOf, sectionName, targetId, targetPath, type Target } from './document';
import type { Editor } from './editor';
import { getPath } from './paths';

export type Tab = NonNullable<FieldSchema['tab']>;

/** Fields of one object inside a target: a section has its settings, its style and what every section has. */
export interface FieldGroup {
  /** Path below the target, "" for the target itself. */
  base: string;
  fields: FieldSchema[];
}

const SINGLE: Record<string, string> = { theme: 'Theme', header: 'Header', footer: 'Footer', floating: 'Floating elements', offers: 'Offers page' };

/** The style settings a section has something for; with `device` what it can do differently there. */
export function styleFields(schema: DesignSchema, type: SectionType, device?: 'tablet' | 'phone'): FieldSchema[] {
  const without: readonly string[] = schemaOf(schema, type)?.no_style ?? [];
  const fit = (fields: FieldSchema[]) => fields.filter(({ key }) => !without.includes(key));
  if (device) return fit(schema.section_style.find(({ key }) => key === device)?.fields ?? []);
  return fit(schema.section_style).map((field) => (field.type === 'group' && field.fields ? { ...field, fields: fit(field.fields) } : field));
}

export function groupsOf(schema: DesignSchema, doc: DesignDoc, target: Target): FieldGroup[] {
  const [kind] = target.split(':');
  if (kind === 'section') {
    const type = getPath(doc, `${targetPath(doc, target) ?? ''}.type`) as SectionType;
    return [
      { base: 'settings', fields: schemaOf(schema, type)?.fields ?? [] },
      { base: 'style', fields: styleFields(schema, type) },
      { base: '', fields: schema.section_base },
    ];
  }
  if (kind === 'popup') return [{ base: '', fields: schema.popup.fields }];
  if (kind === 'page') return [{ base: '', fields: schema.page }];
  return [{ base: '', fields: (schema[kind as 'theme'] as FieldSchema[] | undefined) ?? [] }];
}

/** The field a path leads to and the tab of the inspector it is on. */
export function findField(groups: FieldGroup[], path: string): { field: FieldSchema; tab: Tab } | null {
  for (const { base, fields } of groups) {
    if (base && !path.startsWith(`${base}.`)) continue;
    let keys = path.split('.').slice(base ? 1 : 0);
    let inside: FieldSchema[] | undefined = fields;
    let found: FieldSchema | undefined;
    let tab: Tab = 'content';
    let isInList = false;
    while (keys.length && inside) {
      const next: FieldSchema | undefined = inside.find(({ key }) => key === keys[0]);
      if (!next) break;
      found = next;
      if (!isInList) tab = next.tab ?? tab;
      isInList ||= next.type === 'list';
      keys = keys.slice(next.type === 'list' ? 2 : 1);
      inside = next.fields;
    }
    if (found) return { field: found, tab };
  }
  return null;
}

export function targetName(schema: DesignSchema, doc: DesignDoc, target: Target): string {
  const [kind = ''] = target.split(':');
  const item = getPath(doc, targetPath(doc, target) ?? '') as { name?: string; title?: string } | undefined;
  if (kind === 'section') return item ? sectionName(schema, item as Parameters<typeof sectionName>[1]) : 'Section';
  return (kind === 'popup' ? item?.name : kind === 'page' ? item?.title : SINGLE[kind]) || targetId(target);
}

/** "Title · Big banner slider": names a change at the undo button. */
export function fieldName({ schema, state: { doc } }: Editor, target: Target, path: string): string {
  return [findField(groupsOf(schema, doc, target), path)?.field.label, targetName(schema, doc, target)].filter(Boolean).join(' · ');
}
