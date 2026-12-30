import { fromLch, lighter, readable, toLch } from '@/lib/design/color';
import type { Palette, ThemeDesign } from '@/types/design';

/** Lightness and strength of the quiet colours; the hue comes from the main colour. */
const QUIET = { heading: [0.2, 0.05], text: [0.42, 0.04], soft: [0.975, 0.013], line: [0.925, 0.015] } as const;
/** Radians between the main colour and one that stands out from it. */
const OPPOSITE = Math.PI * 0.8;

const inHue = <K extends string>(steps: Record<K, readonly [number, number]>, h: number, strength: number) =>
  Object.fromEntries(Object.entries<readonly [number, number]>(steps).map(([key, [l, c]]) => [key, fromLch({ l, c: c * strength, h })])) as Record<K, string>;

/** A whole look from one colour: a palette, and buttons that fit. Everything else of the theme stays. */
export function themeFrom(brand: string, theme: ThemeDesign): ThemeDesign {
  const main = readable(brand);
  const { c, h } = toLch(main);
  const strength = Math.min(1, c / 0.12);
  const colors: Palette = {
    ...inHue(QUIET, h, strength),
    brand: main,
    accent: fromLch({ l: 0.86, c: 0.16, h: h + OPPOSITE }),
    sale: '#e11d48',
    success: '#0b8a4b',
    star: '#f5a623',
    page: '#ffffff',
    surface: '#ffffff',
  };
  return { ...theme, colors, button: { ...theme.button, from: lighter(main, -0.06), to: main, text: '#ffffff' } };
}
