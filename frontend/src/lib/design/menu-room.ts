import type { HeaderDesign, ThemeDesign } from '@/types/design';

/** Widths of the menu row in pixels, and the class for entries that need at least that much. */
const ROWS: [px: number, fitClass: string][] = [
  [840, ''],
  [900, '@max-[900px]:hidden'],
  [960, '@max-[960px]:hidden'],
  [1060, '@max-[1060px]:hidden'],
  [1180, '@max-[1180px]:hidden'],
  [1300, '@max-[1300px]:hidden'],
  [1440, '@max-[1440px]:hidden'],
];
/** Below this width the row is set tighter (see NavBar), so more goes into it. */
const ROOMY = 1300;
const TIGHT = 1.067;
const LETTER = 6.7;

type Menu = HeaderDesign['menu'];

/** Entries that visitors see. */
export const shownItems = ({ items }: Menu) => items.filter(({ hidden }) => !hidden);

/**
 * The width of the row each shown entry needs, Infinity when none is enough: marked entries and the buttons always stay,
 * the others give way from the end. Rough widths are enough.
 */
function roomFor(menu: Menu, { fonts, layout }: ThemeDesign): number[] {
  const scale = (fonts.body_scale * layout.body.desktop) / 10000;
  const letters = (text: string) => text.length * LETTER * scale;
  const extras = (badge: string | null, kind: string) => (badge ? letters(badge) + 12 : 0) + (kind === 'link' ? 0 : 13);
  const items = shownItems(menu);
  let used = (menu.show_all_categories ? letters('All Categories') + 89 : 0) + (menu.button ? letters(menu.button.label) + 48 : 0);
  for (const { label, highlight, badge, kind } of items) if (highlight) used += letters(label) + 58 + extras(badge, kind);
  return items.map(({ label, highlight, badge, kind }) => {
    if (highlight) return 0;
    used += letters(label) + 14 + extras(badge, kind);
    return ROWS.find(([px]) => used <= (px < ROOMY ? px * TIGHT : px))?.[0] ?? Infinity;
  });
}

/** For each shown entry the class that hides it where the row has no room for it. */
export const fitClasses = (menu: Menu, theme: ThemeDesign): string[] => roomFor(menu, theme).map((need) => ROWS.find(([px]) => need <= px)?.[1] ?? 'hidden');

/** The shown entries that are missing from the row in a window of this width. */
export function withoutRoom(menu: Menu, theme: ThemeDesign, window: number): Menu['items'] {
  const { width, gutter } = theme.layout;
  // The edges are those of `container-shell`; 15 px are the scroll bar.
  const row = Math.max(ROWS[0]?.[0] ?? 0, Math.min(window - 15, width) - 2 * (gutter.desktop + 16));
  const needs = roomFor(menu, theme);
  return shownItems(menu).filter((_, i) => (needs[i] ?? 0) > row);
}
