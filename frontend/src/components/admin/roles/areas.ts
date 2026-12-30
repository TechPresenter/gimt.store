import { Check, Eye, Minus, type LucideIcon } from 'lucide-react';
import { NAV, type Level, type NavItem } from '@/lib/admin/nav';
import type { AdminResource, Permissions } from '@/types/admin';

export type Grant = Level | 'none';

/** One right: the pages of the panel that belong together. */
export interface Area {
  resource: AdminResource;
  label: string;
  /** Sign of its group in the menu; only on the first area of a group. */
  Icon?: LucideIcon;
  pages: string[];
}

const nameOf = ({ short, label }: NavItem) => short ?? label;
const uses = ({ resource }: NavItem, wanted: AdminResource) => [resource].flat().includes(wanted);

/** All rights in the order of the menu and with its names. A right that opens pages in several groups stands in the one named like it, or else in the first. */
export const AREAS: Area[] = NAV.reduce<Area[]>((areas, { key, label, icon, items }) => {
  const known = new Set<string>([...areas.map(({ resource }) => resource), ...NAV.map((group) => group.key).filter((other) => other !== key)]);
  const own = [...new Set(items.flatMap(({ resource }) => (typeof resource === 'string' && !known.has(resource) ? resource : [])))];
  const pages = NAV.flatMap((group) => group.items);
  return [
    ...areas,
    ...own.map((resource, i) => ({
      resource,
      label: i ? items.filter((item) => uses(item, resource)).map(nameOf).join(', ') : label,
      Icon: i ? undefined : icon,
      pages: pages.filter((item) => uses(item, resource)).map(nameOf),
    })),
  ];
}, []);

export const GRANTS: Record<Grant, { label: string; text: string; Icon: LucideIcon; look: string }> = {
  none: { label: 'None', text: 'No access', Icon: Minus, look: 'text-ink-500/60' },
  view: { label: 'View', text: 'Can only look', Icon: Eye, look: 'bg-tile-9 text-blue-ink' },
  edit: { label: 'Change', text: 'Can change', Icon: Check, look: 'bg-mint-soft text-mint-ink' },
};
export const RANK: Record<Grant, number> = { none: 0, view: 1, edit: 2 };

export const grantOf = (permissions: Permissions, resource: AdminResource): Grant => permissions[resource] ?? 'none';

/** Always in the order of the menu, so that a form sees when the rights are the same as before. */
export const permissionsWith = (grant: (area: Area) => Grant): Permissions => Object.fromEntries(AREAS.map((area) => [area.resource, grant(area)]).filter(([, level]) => level !== 'none'));

export const areasWith = (permissions: Permissions, level: Level) => AREAS.filter(({ resource }) => permissions[resource] === level);

const LISTED = 4;
const names = (areas: Area[]) => areas.slice(0, LISTED).map(({ label }) => label).join(', ') + (areas.length > LISTED ? ` and ${areas.length - LISTED} more` : '');

/** The rights in one or two sentences, for choosing a role. */
export function inWords(permissions: Permissions): string {
  const [edit, view] = [areasWith(permissions, 'edit'), areasWith(permissions, 'view')];
  if (edit.length === AREAS.length) return 'Can see and change everything.';
  return [edit.length && `Can change ${names(edit)}.`, view.length && `Can look at ${names(view)}.`].filter(Boolean).join(' ');
}
