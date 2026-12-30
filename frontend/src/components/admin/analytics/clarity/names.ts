import { Bug, ChevronsUpDown, CircleAlert, MousePointerBan, MousePointerClick, Undo2, type LucideIcon } from 'lucide-react';
import type { ClarityDimension, ClarityLinks, ClarityNumbers, ClarityTrouble } from '@/types/clarity';
import { duration, percent } from '@/lib/format';

export const TROUBLE: Record<ClarityTrouble, { label: string; text: string; Icon: LucideIcon }> = {
  rage: { label: 'Rage clicks', text: 'Many fast clicks on one spot. Something does not answer, or is too slow.', Icon: MousePointerClick },
  dead: { label: 'Dead clicks', text: 'A click after which nothing happens. Something looks like a button, but is none.', Icon: MousePointerBan },
  quick_back: { label: 'Quick returns', text: 'People open a page and go back almost at once. It was not what they expected.', Icon: Undo2 },
  excessive_scroll: { label: 'Endless scrolling', text: 'Far more scrolling than usual. People look for something and do not find it.', Icon: ChevronsUpDown },
  script_error: { label: 'Page errors', text: 'The page had an error in the browser. Show these to a developer.', Icon: Bug },
  click_error: { label: 'Errors after a click', text: 'A click was followed by an error of the page. Show these to a developer.', Icon: CircleAlert },
};
export const TROUBLES = Object.keys(TROUBLE) as ClarityTrouble[];

export const SPLITS: Record<ClarityDimension, string> = { device: 'Devices', browser: 'Browsers', os: 'Systems', country: 'Countries', source: 'Sources' };

export const share = (value: number | null) => (value === null ? '–' : percent(value, 1));
export const time = (value: number | null) => (value === null ? '–' : duration(value));

/** Recordings in Clarity that show this trouble; null when Clarity has no such filter or no project is set. */
export const recordingsOf = (links: ClarityLinks | null, trouble: ClarityTrouble) => (links && trouble in links.trouble ? links.trouble[trouble as keyof ClarityLinks['trouble']] : null);

/** The six kinds of trouble as columns of a table. */
export const troubleShare = (row: ClarityNumbers, trouble: ClarityTrouble) => share(row.trouble[trouble].share);
