import type { ThemeDesign } from '@/types/design';
import catalog from '../../../public/fonts/catalog.json';

export type FontFamily = (typeof catalog)[number];
/** Families an owner can choose, built by tools/fonts/build.mjs. */
export const FONTS: FontFamily[] = catalog;

/** globals.css already declares this one: it is the font of the original design and of the admin panel. */
export const BASE_FONT = 'noto-sans';

export const fontBySlug = (slug: string): FontFamily | undefined => FONTS.find((font) => font.slug === slug);

/** @font-face rules of a family and of the system font that stands in for it, shaped so that nothing moves when the web font arrives. */
export const fontFaces = ({ name, files, fallback: f }: FontFamily) =>
  files.map(({ file, weight, range }) => `@font-face{font-family:'${name}';font-weight:${weight};font-display:swap;src:url(${file}) format('woff2');unicode-range:${range}}`).join('') +
  `@font-face{font-family:'${name} Fallback';src:local('${f.local}');size-adjust:${f.size_adjust};ascent-override:${f.ascent};descent-override:${f.descent};line-gap-override:${f.line_gap}}`;

/** font-family value; Hindi letters come from Noto Sans when the family has none. */
export const fontStack = ({ name, devanagari }: FontFamily) => `'${name}','${name} Fallback'${devanagari ? '' : ",'Noto Sans'"}`;

/** The Latin files worth fetching before the stylesheet asks for them. */
export function fontPreloads({ fonts }: ThemeDesign): string[] {
  const pick = (slug: string, weight: number) => {
    const latin = fontBySlug(slug)?.files.filter((file) => file.subset === 'latin') ?? [];
    return latin.reduce<(typeof latin)[number] | undefined>((best, file) => (!best || Math.abs(Number(file.weight) - weight) < Math.abs(Number(best.weight) - weight) ? file : best), undefined)?.file;
  };
  return [...new Set([pick(fonts.body, 400), pick(fonts.heading, fonts.heading_weight)])].filter((file) => file !== undefined);
}
