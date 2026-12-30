import type { FieldSchema } from '@/types/design';

export type Tab = NonNullable<FieldSchema['tab']>;
export const TABS: { value: Tab; label: string }[] = [
  { value: 'content', label: 'Content' },
  { value: 'style', label: 'Style' },
  { value: 'behaviour', label: 'Behaviour' },
];

export type Values = Record<string, unknown>;

/** The fields of one tab. Parts of a group may sit on other tabs than the group itself; the group then appears on each of them. */
export function fieldsOn(fields: FieldSchema[], tab: Tab | undefined, inherited: Tab = 'content'): FieldSchema[] {
  if (!tab) return fields;
  return fields.flatMap((field) => {
    const own = field.tab ?? inherited;
    if (field.type !== 'group') return own === tab ? [field] : [];
    const inside = fieldsOn(field.fields ?? [], tab, own);
    return inside.length ? [{ ...field, fields: inside }] : [];
  });
}

/** Tabs that hold at least one of the fields. */
export const tabsOf = (fields: FieldSchema[]): Tab[] => TABS.map((tab) => tab.value).filter((tab) => fieldsOn(fields, tab).length > 0);

export const isShown = ({ when }: FieldSchema, values: Values) => !when || when.in.some((allowed) => allowed === values[when.key]);

export const joinPath = (...parts: (string | number | undefined)[]) => parts.filter((part) => part !== undefined && part !== '').join('.');
export const isInside = (path: string | null | undefined, base: string) => !!path && (path === base || path.startsWith(`${base}.`));
export const errorsInside = (errors: Record<string, string>, base: string) => Object.keys(errors).filter((path) => isInside(path, base)).length;

/** What a field holds while nothing has been entered; the server fills in better values for whole sections. */
function emptyValue(field: FieldSchema): unknown {
  if (field.nullable) return null;
  switch (field.type) {
    case 'toggle':
      return false;
    case 'number':
    case 'range':
      return field.min ?? 0;
    case 'select':
      return field.options?.[0]?.value ?? '';
    case 'list':
    case 'strings':
      return [];
    case 'group':
      return emptyValues(field.fields ?? []);
    default:
      return '';
  }
}
export const emptyValues = (fields: FieldSchema[]): Values => Object.fromEntries(fields.map((field) => [field.key, emptyValue(field)]));
