import type { Section, SectionStyle } from '@/types/design';

/** What a section does differently on tablets and phones: variables for its style attribute and the classes that read them. */
export interface DeviceStyle {
  vars: Record<string, string | number | undefined>;
  classes: (string | false | null | undefined)[];
}

/** Distances for phones without a value of their own are this part of the larger device's, as everywhere in the editor. */
const PHONE_SHARE = 0.7;
const ALIGN = {
  tablet: { left: 'md:max-lg:align-left', center: 'md:max-lg:align-center' },
  phone: { left: 'max-md:align-left', center: 'max-md:align-center' },
};
const COLUMNS = {
  tablet: { 1: 'md:max-lg:cols-1', 2: 'md:max-lg:cols-2', 3: 'md:max-lg:cols-3', 4: 'md:max-lg:cols-4' },
  phone: { 1: 'max-md:cols-1', 2: 'max-md:cols-2', 3: 'max-md:cols-3', 4: 'max-md:cols-4' },
};

/** null while the section is the same everywhere. An empty value follows the larger device. */
export function deviceStyle(style: SectionStyle, place?: { tablet: number; phone: number }): DeviceStyle | null {
  const { tablet, phone } = style;
  if (!tablet && !phone && !place) return null;
  const vars: DeviceStyle['vars'] = {};
  const classes: DeviceStyle['classes'] = [];

  for (const [key, name, onTablet, onPhone] of [
    ['padding_top', '--pt', 'md:max-lg:pt-(--pt-t)', 'max-md:pt-(--pt-p)'],
    ['padding_bottom', '--pb', 'md:max-lg:pb-(--pb-t)', 'max-md:pb-(--pb-p)'],
  ] as const) {
    const middle = tablet?.[key] ?? null;
    const small = phone?.[key] ?? (middle === null ? null : Math.round(middle * PHONE_SHARE));
    if (middle !== null) vars[`${name}-t`] = `${middle}px`;
    if (small !== null) vars[`${name}-p`] = `${small}px`;
    classes.push(middle !== null && onTablet, small !== null && onPhone);
  }

  const middleScale = tablet?.heading_scale ?? style.heading_scale;
  Object.assign(vars, { '--hs-d': style.heading_scale / 100, '--hs-t': middleScale / 100, '--hs-p': (phone?.heading_scale ?? middleScale) / 100 });
  classes.push('[--hs-section:var(--hs-d)] md:max-lg:[--hs-section:var(--hs-t)] max-md:[--hs-section:var(--hs-p)]');

  const middleAlign = tablet?.align ?? null;
  const smallAlign = phone?.align ?? middleAlign;
  const middleColumns = tablet?.columns ?? null;
  const smallColumns = phone?.columns ?? middleColumns;
  classes.push(middleAlign && ALIGN.tablet[middleAlign], smallAlign && ALIGN.phone[smallAlign], middleColumns && COLUMNS.tablet[middleColumns], smallColumns && COLUMNS.phone[smallColumns]);

  if (place) {
    Object.assign(vars, { '--o-t': place.tablet, '--o-p': place.phone });
    classes.push('md:max-lg:order-(--o-t) max-md:order-(--o-p)');
  }
  return { vars, classes };
}

/** The place of every section on tablets and phones when one of them has a place of its own there; the others close up around it. */
export function placesOf(sections: Pick<Section, 'id' | 'style'>[]): Map<string, { tablet: number; phone: number }> | null {
  if (!sections.some(({ style }) => style.tablet?.order || style.phone?.order)) return null;
  const orderBy = (wanted: (style: SectionStyle) => number | null | undefined) => {
    const ids = sections.filter(({ style }) => !wanted(style)).map(({ id }) => id);
    const moved = sections.map(({ id, style }) => ({ id, at: wanted(style) })).filter((item): item is { id: string; at: number } => !!item.at);
    for (const { id, at } of moved.sort((a, b) => a.at - b.at)) ids.splice(at - 1, 0, id);
    return ids;
  };
  const onTablet = orderBy((style) => style.tablet?.order);
  const onPhone = orderBy((style) => style.phone?.order ?? style.tablet?.order);
  return new Map(sections.map(({ id }) => [id, { tablet: onTablet.indexOf(id) + 1, phone: onPhone.indexOf(id) + 1 }]));
}
