import type { Hex } from '@/types/design';

/** Colour maths for the theme: OKLCH keeps lightness, and with it the contrast, while the hue changes. */
export interface Lch {
  l: number;
  c: number;
  /** Radians. */
  h: number;
}
type Rgb = [number, number, number];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const channels = (hex: Hex): Rgb => [1, 3, 5].map((at) => linear(parseInt(hex.slice(at, at + 2), 16) / 255)) as Rgb;
const toHex = (rgb: Rgb): Hex => `#${rgb.map((v) => Math.round(clamp(gamma(clamp(v, 0, 1)), 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`;

export function toLch(hex: Hex): Lch {
  const [r, g, b] = channels(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(a, y), h: Math.atan2(y, a) };
}

function toRgb({ l, c, h }: Lch): Rgb {
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z];
}

const fits = (color: Lch) => toRgb(color).every((v) => v >= -0.0005 && v <= 1.0005);

/** How strong a colour is, from 0 for grey to 1 for the strongest of its lightness and hue that a screen can show. */
export function vividness({ l, c, h }: Lch): number {
  let [low, high] = [0, 0.4];
  for (let i = 0; i < 12; i++) {
    const middle = (low + high) / 2;
    if (fits({ l, c: middle, h })) low = middle;
    else high = middle;
  }
  return low === 0 ? 0 : c / low;
}

/** The nearest colour a screen can show with the same lightness and hue. */
export function fromLch(color: Lch): Hex {
  let c = color.c;
  for (let i = 0; i < 24 && !fits({ ...color, c }); i++) c *= 0.92;
  return toHex(toRgb({ ...color, l: clamp(color.l, 0, 1), c }));
}

const luminance = (hex: Hex) => {
  const [r, g, b] = channels(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast, 1 to 21. */
export function contrast(a: Hex, b: Hex): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** `share` of `b` mixed into `a`, 0 to 1. */
export function mix(a: Hex, b: Hex, share: number): Hex {
  const from = parseInt(a.slice(1, 7), 16);
  const to = parseInt(b.slice(1, 7), 16);
  return `#${[16, 8, 0].map((bit) => Math.round(((from >> bit) & 255) * (1 - share) + ((to >> bit) & 255) * share).toString(16).padStart(2, '0')).join('')}`;
}

export const lighter = (hex: Hex, by: number): Hex => {
  const color = toLch(hex);
  return fromLch({ ...color, l: clamp(color.l + by, 0.05, 0.99) });
};

/** Dark or white text, whichever is easier to read on the colour. */
export const inkOn = (ground: Hex, dark: Hex = '#0b0b2b'): Hex => (contrast('#ffffff', ground) >= contrast(dark, ground) ? '#ffffff' : dark);

/** The colour, darkened just enough to be read on `ground`, or lightened when the ground is dark. */
export function readable(hex: Hex, ground: Hex = '#ffffff', least = 4.5): Hex {
  const step = inkOn(ground) === '#ffffff' ? 0.02 : -0.02;
  let color = hex.slice(0, 7);
  for (let i = 0; i < 40 && contrast(color, ground) < least; i++) color = lighter(color, step);
  return color;
}
