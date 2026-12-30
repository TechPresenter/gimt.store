import type { Hex, SiteDesign, ThemeDesign } from '@/types/design';
import { contrast, fromLch, inkOn, lighter, mix, readable, toLch, vividness, type Lch } from './color';
import { cartLook, type CartLook } from './cart-button';
import { DEFAULT_DOC } from './defaults';
import { BASE_FONT, fontBySlug, fontFaces, fontStack } from './fonts';
import { layoutCss, layoutOptions, round } from './layout';
import { toneName, TONES } from './tones';

const BASE = DEFAULT_DOC.theme;
/** Steps of the brand colour as designed; 600 is the brand colour itself. */
const STEPS: Record<number, Hex> = {
  50: '#f3eefe', 100: '#e4d8fe', 200: '#d6c6fd', 300: '#c4a7fb', 400: '#9b5cf6', 500: '#7c3aed', 600: '#6d28d9', 700: '#5b14d6', 800: '#4312b0', 900: '#2e1a8c', 950: '#1e0b4b',
};
/** Tailwind's radii and the store's own, in pixels, for a product card of 12 px. */
const RADII = { md: 6, lg: 8, xl: 12, '2xl': 16, '3xl': 24, card: 14 };

const same = (a: Hex, b: Hex) => a.toLowerCase() === b.toLowerCase();
const opaque = (hex: Hex) => hex.slice(0, 7).toLowerCase();

/** For the table of tokens in the admin panel. */
export { STEPS as BRAND_STEPS };

/** The designed artwork runs from blue to pink. Around another brand colour the same turn would leave its family, so half of it stays. */
const KEPT_TURN = 0.5;

/**
 * Turns a designed purple into the matching shade of another brand colour: same lightness, new hue and strength. Screens show
 * far stronger purples than teals or greens, so strength is measured by what is possible in each hue.
 */
export function shifter(brand: Hex): (hex: Hex, adjust?: Partial<Lch>) => Hex {
  if (same(brand, BASE.colors.brand)) return (hex) => hex;
  const from = toLch(STEPS[600] ?? brand);
  const to = toLch(brand);
  const strength = Math.min(1.1, vividness(to) / vividness(from));
  return (hex, adjust = {}) => {
    const color = toLch(hex);
    const apart = color.h - from.h;
    const turn = Math.atan2(Math.sin(apart), Math.cos(apart));
    return fromLch({ l: color.l, c: color.c * strength, h: to.h + turn * KEPT_TURN, ...adjust });
  };
}

/** From here on a designed colour is dark enough to carry white text. */
const CARRIES_WHITE = 3;

function brandCss(brand: Hex): string[] {
  const shift = shifter(brand);
  // The eye sees yellow or green as brighter than a purple of the same lightness: white text must stay as clear as it was.
  const artwork = (hex: Hex) => {
    const designed = contrast('#ffffff', hex);
    return designed < CARRIES_WHITE ? shift(hex) : readable(shift(hex), '#ffffff', designed);
  };
  const main = readable(brand);
  const { l } = toLch(main);
  const steps = Object.entries(STEPS).map(([step, designed]) => {
    const number = Number(step);
    if (number === 600) return [step, main];
    // A light brand colour shows itself in the accents and is darkened only where text needs it.
    if (number === 500 && !same(main, brand)) return [step, brand];
    if (number === 500) return [step, shift(designed, { l: Math.min(toLch(designed).l, l + 0.09) })];
    return [step, number > 600 ? readable(shift(designed, { l: Math.min(toLch(designed).l, l - (number - 600) * 0.0004 - 0.03) }), '#ffffff', 7) : shift(designed)];
  });
  return [
    ...steps.map(([step, color]) => `--color-brand-${step}:${color}`),
    ...TONES.artwork.map((hex) => `${toneName(hex)}:${artwork(hex)}`),
    // Purple silhouettes in pictures take the colour of the ground they stand on.
    '--art-blend:luminosity',
  ];
}

/** The colours of the buttons as visitors see them: in the main colour until they get some of their own. */
export function buttonColors(button: ThemeDesign['button'], brand: Hex): { from: Hex; to: Hex; recoloured: boolean } {
  const recoloured = !same(button.from, BASE.button.from) || !same(button.to, BASE.button.to);
  const shift = shifter(brand);
  return { from: opaque(recoloured ? button.from : shift(BASE.button.from)), to: opaque(recoloured ? button.to : shift(BASE.button.to)), recoloured };
}

/** The "Add to cart" button of a theme, also for the samples in the admin panel. */
export const cartOf = ({ cart, button, colors }: ThemeDesign): CartLook => cartLook(cart, { ...buttonColors(button, opaque(colors.brand)), text: button.text }, { brand: opaque(colors.brand), surface: opaque(colors.surface) });

function buttonCss(button: ThemeDesign['button'], brand: Hex): string[] {
  const css: string[] = [];
  const { from, to: second, recoloured } = buttonColors(button, brand);
  const to = button.style === 'solid' ? from : second;
  if (button.style === 'outline') {
    const ink = readable(from);
    const plain = [...TONES.from, ...TONES.to].map((hex) => `${toneName(hex)}:var(--color-surface)`);
    const hover = [...TONES.fromHover, ...TONES.toHover].map((hex) => `${toneName(hex)}:${mix('#ffffff', from, 0.1)}`);
    css.push(...plain, ...hover, `--btn-ink:${ink}`, `--btn-ring:${ink}`);
  } else {
    if (recoloured || button.style === 'solid' || !same(brand, BASE.colors.brand)) {
      const group = (hexes: Hex[], color: Hex) => hexes.map((hex) => `${toneName(hex)}:${color}`);
      css.push(...group(TONES.from, from), ...group(TONES.to, to), ...group(TONES.fromHover, lighter(from, -0.05)), ...group(TONES.toHover, lighter(to, -0.05)));
    }
    if (!same(button.text, BASE.button.text)) css.push(`--btn-ink:${button.text}`);
  }
  if (button.radius !== BASE.button.radius) css.push(`--radius-btn:${button.radius}px`, `--radius-btn-lg:${button.radius}px`, `--radius-btn-pill:${button.radius}px`);
  return css;
}

function colorCss(colors: ThemeDesign['colors']): string[] {
  const css: string[] = [];
  const changed = (key: keyof ThemeDesign['colors']) => !same(colors[key], BASE.colors[key]);
  if (changed('accent')) css.push(`--color-sun-400:${colors.accent}`, `--color-sun-500:${lighter(colors.accent, -0.05)}`, `--color-sun-ink:${inkOn(colors.accent)}`);
  if (changed('heading')) css.push(`--color-ink-950:${colors.heading}`, `--color-ink-900:${mix(colors.heading, '#ffffff', 0.06)}`);
  if (changed('text')) css.push(`--color-ink-600:${colors.text}`, `--color-ink-500:${readable(mix(colors.text, '#ffffff', 0.2), colors.soft)}`);
  if (changed('sale')) {
    // Readable on the pale red behind a price as well as on white.
    const pale = mix('#ffffff', colors.sale, 0.13);
    const strong = readable(colors.sale, pale);
    css.push(
      `--color-rose:${strong}`, `--color-rose-soft:${pale}`, `--color-rose-line:${mix('#ffffff', colors.sale, 0.2)}`, `--color-rose-ink:${strong}`,
      `--color-badge:${strong}`, `--color-sale-from:${lighter(strong, -0.03)}`, `--color-sale-to:${strong}`, `--color-tag-from:${lighter(strong, -0.03)}`, `--color-tag-to:${strong}`,
    );
  }
  if (changed('success')) {
    const soft = mix('#ffffff', colors.success, 0.15);
    css.push(`--color-mint:${colors.success}`, `--color-mint-soft:${soft}`, `--color-mint-ink:${readable(colors.success, soft)}`);
  }
  if (changed('star')) css.push(`--color-star:${colors.star}`);
  if (changed('soft')) css.push(`--color-soft:${colors.soft}`, `--color-band:${colors.soft}`, `--color-haze:${mix(colors.soft, '#ffffff', 0.25)}`);
  if (changed('line')) css.push(`--color-line:${colors.line}`);
  if (changed('page')) css.push(`--color-page:${colors.page}`);
  if (changed('surface')) css.push(`--color-surface:${colors.surface}`);
  return css;
}

function fontCss(fonts: ThemeDesign['fonts']): { faces: string; vars: string[]; heading: string[] } {
  const vars: string[] = [];
  const heading: string[] = [];
  const body = fontBySlug(fonts.body);
  const title = fontBySlug(fonts.heading);
  if (body && fonts.body !== BASE_FONT) vars.push(`--font-body:${fontStack(body)}`);
  if (title && fonts.heading !== fonts.body) vars.push(`--font-title:${fontStack(title)}`);
  if (fonts.heading_weight !== BASE.fonts.heading_weight) heading.push(`--font-weight-bold:${fonts.heading_weight}`, `--font-weight-extrabold:${Math.min(900, fonts.heading_weight + 100)}`);
  if (fonts.heading_spacing !== 0) heading.push(`letter-spacing:${fonts.heading_spacing / 100}em`);
  const faces = [...new Set([body, title])].filter((font) => font && font.slug !== BASE_FONT).map((font) => (font ? fontFaces(font) : '')).join('');
  return { faces, vars, heading };
}

/** The designed shadows: their colour, and each layer with its strength in percent. */
const SHADOWS = {
  card: ['#2e1a8c', [['0 1px 2px', 4], ['0 4px 16px', 5]]],
  lift: ['#2e1a8c', [['0 2px 4px', 5], ['0 12px 28px', 12]]],
  pop: ['#1e0b4b', [['0 4px 10px', 6], ['0 18px 48px', 18]]],
} as const;
const STRONG_SHADOWS = { card: [['0 2px 4px', 8], ['0 10px 26px', 13]], lift: [['0 4px 8px', 10], ['0 20px 44px', 22]], pop: SHADOWS.pop[1] } as const;

function shadowCss({ card, elements }: ThemeDesign, brand: Hex): string[] {
  const isStrong = card.shadow === 'strong';
  if (!isStrong && elements.shadow === 100 && same(brand, BASE.colors.brand)) return [];
  const shift = shifter(brand);
  return (['card', 'lift', 'pop'] as const).map((name) => {
    const [color, layers] = SHADOWS[name];
    const drawn = (isStrong ? STRONG_SHADOWS[name] : layers).map(([shape, percent]) => `${shape} color-mix(in srgb,${shift(color)} ${round((percent * elements.shadow) / 100)}%,transparent)`);
    return `--shade-${name}:${drawn.join(',')}`;
  });
}

function shapeCss({ card, motion }: ThemeDesign): string[] {
  const css: string[] = [];
  if (card.radius !== BASE.card.radius) {
    const scale = card.radius / BASE.card.radius;
    css.push(`--radius-product:${card.radius}px`, ...Object.entries(RADII).map(([name, px]) => `--radius-${name}:${round(px * scale)}px`));
  }
  if (motion.duration !== BASE.motion.duration) css.push(`--reveal-ms:${motion.duration}ms`);
  return css;
}

export interface ThemeOutput {
  /** Rules for a <style> element; empty for the original design. */
  css: string;
  /** Attributes of the element around the shop for options that change more than a value; globals.css reads them. */
  attributes: Record<`data-${string}`, string>;
}

const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
/** A half-typed colour in the editor counts as the designed one, and nothing but colours reaches the style sheet. */
const clean = <T extends object>(group: T, designed: T): T =>
  Object.fromEntries(Object.entries(group).map(([key, value]) => [key, key !== 'style' && typeof value === 'string' && !HEX.test(value) ? designed[key as keyof T] : value])) as T;

/** Only what differs from the original design is written, so an untouched theme costs nothing. */
export function themeOutput(input: ThemeDesign): ThemeOutput {
  const theme: ThemeDesign = { ...input, colors: clean(input.colors, BASE.colors), button: clean(input.button, BASE.button) };
  const { colors, card, motion, elements } = theme;
  const brand = opaque(colors.brand);
  const fonts = fontCss(theme.fonts);
  const colours = [...(same(brand, BASE.colors.brand) ? [] : brandCss(brand)), ...buttonCss(theme.button, brand), ...colorCss(colors), ...shadowCss(theme, brand)];
  const shapes = [...fonts.vars, ...shapeCss(theme)];
  const cart = cartOf(theme);
  const options: [name: string, value: string | boolean, designed: string | boolean][] = [
    ['motion', motion.level, BASE.motion.level],
    ['card-hover', motion.card_hover, BASE.motion.card_hover],
    ['btn-hover', motion.button_hover, BASE.motion.button_hover],
    ['card-button', card.button, BASE.card.button],
    ['card-shadow', card.shadow, BASE.card.shadow],
    ['card-border', card.border, true],
    ['card-author', card.show_author, true],
    ['card-rating', card.show_rating, true],
    ['card-discount', card.show_discount, true],
    ['card-wishlist', card.show_wishlist, true],
    ...layoutOptions(theme.layout, elements),
  ];
  return {
    css: [
      fonts.faces,
      colours.length ? `:root{${colours.join(';')}}` : '',
      theme.cart.style === 'designed' ? '' : `:root{${Object.entries(cart.vars).map(([name, value]) => `${name}:${value}`).join(';')}}`,
      shapes.length ? `:root{${shapes.join(';')}}` : '',
      layoutCss(theme),
      fonts.heading.length ? `:is(h1,h2,h3,h4):not(.font-body){${fonts.heading.join(';')}}` : '',
    ].join(''),
    attributes: { ...Object.fromEntries(options.filter(([, value, designed]) => value !== designed).map(([name, value]) => [`data-${name}`, value === false ? 'off' : String(value)])), ...cart.attributes },
  };
}

/** Colour of the browser's own bar on phones: that of the bar at the top of the page. */
export function barColor({ theme, header: { topbar } }: Pick<SiteDesign, 'theme' | 'header'>): Hex {
  const own = topbar.show ? topbar.background.color : theme.colors.brand;
  if (own) return opaque(own);
  const designed = STEPS[900] ?? BASE.colors.brand;
  return same(theme.colors.brand, BASE.colors.brand) ? designed : shifter(theme.colors.brand)(designed);
}
