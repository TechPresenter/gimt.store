import type { DeviceSet, ShowRules } from '@/types/design';

/** "on phones" */
export const DEVICE_WORDS: Record<DeviceSet, string> = {
  all: 'on every device', desktop: 'on computers', tablet: 'on tablets', phone: 'on phones', desktop_tablet: 'on computers and tablets', desktop_phone: 'on computers and phones', tablet_phone: 'on tablets and phones',
};
const AUDIENCES: Record<ShowRules['audience'], string> = { all: 'Everybody', new: 'First-time visitors', returning: 'Visitors who come back', guest: 'Visitors who are not signed in', customer: 'Signed-in customers' };

/** The display conditions of a floating button or bar as one sentence: "Everybody on phones, after 5 seconds". */
export function rulesInWords({ audience, devices, show_on, hide_on, after_seconds, after_percent, hours, starts_at, ends_at }: ShowRules): string {
  return [
    `${AUDIENCES[audience]} ${DEVICE_WORDS[devices]}`,
    show_on.length ? `only on ${show_on.length === 1 ? 'one kind of page' : `${show_on.length} kinds of pages`}` : null,
    hide_on.length ? 'not on every page' : null,
    after_seconds ? `after ${after_seconds} seconds` : null,
    after_percent ? `after scrolling ${after_percent}%` : null,
    hours ? `from ${hours.from} to ${hours.to}` : null,
    starts_at || ends_at ? 'between set dates' : null,
  ]
    .filter(Boolean)
    .join(', ');
}
