import { BRAND_STEPS, themeOutput } from '@/lib/design/theme';
import { fontBySlug } from '@/lib/design/fonts';
import type { Palette, ThemeDesign } from '@/types/design';

export interface Token {
  /** Name of the CSS variable. */
  name: string;
  use: string;
  value: string;
}
export interface TokenGroup {
  title: string;
  tokens: Token[];
}

const read = (css: string): Record<string, string> => Object.fromEntries([...css.matchAll(/(--[\w-]+):([^;{}]+)/g)].map(([, name = '', value = '']) => [name, value]));

const ROLES: [key: keyof Palette, name: string, use: string][] = [
  ['page', 'page', 'Behind everything'],
  ['surface', 'surface', 'Cards, menus, fields, windows'],
  ['soft', 'soft', 'Behind every second section'],
  ['line', 'line', 'Lines and borders'],
  ['heading', 'ink-950', 'Headings'],
  ['text', 'ink-600', 'Text'],
  ['accent', 'sun-400', 'Highlights and buttons on banners'],
  ['sale', 'rose', 'Prices and discounts'],
  ['success', 'mint', 'Savings, in stock'],
  ['star', 'star', 'Rating stars'],
];

/** The values the shop's style sheet gets from a theme, by the names that own CSS can use. */
export function tokensOf(theme: ThemeDesign): TokenGroup[] {
  const changed = read(themeOutput(theme).css);
  const { colors, button, card, fonts } = theme;
  const px = (value: number) => `${value}px`;
  return [
    {
      title: 'Main colour in all shades',
      tokens: Object.entries(BRAND_STEPS).map(([step, designed]) => {
        const name = `--color-brand-${step}`;
        return { name, use: Number(step) === 600 ? 'Main colour: links, icons, buttons' : Number(step) < 400 ? 'Tints behind and around things' : 'Filled areas and stronger text', value: changed[name] ?? designed };
      }),
    },
    { title: 'Colours', tokens: ROLES.map(([key, name, use]) => ({ name: `--color-${name}`, use, value: changed[`--color-${name}`] ?? colors[key] })) },
    {
      title: 'Shapes and letters',
      tokens: [
        { name: '--radius-btn', use: 'Corners of buttons', value: px(button.radius) },
        { name: '--radius-product', use: 'Corners of product cards', value: px(card.radius) },
        { name: '--font-heading', use: 'Headings', value: fontBySlug(fonts.heading)?.name ?? fonts.heading },
        { name: '--font-sans', use: 'Text', value: fontBySlug(fonts.body)?.name ?? fonts.body },
      ],
    },
  ];
}
