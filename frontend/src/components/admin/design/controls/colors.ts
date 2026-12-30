import type { Background, Hex } from '@/types/design';
import { contrast, lighter } from '@/lib/design/color';

/** Hue 0–360, saturation and value 0–1, alpha 0–1: what the picker's sliders stand for. */
export interface Hsva {
  h: number;
  s: number;
  v: number;
  a: number;
}

const byte = (value: number) => Math.round(value * 255).toString(16).padStart(2, '0');

export function toHsva(hex: Hex): Hsva {
  const [r = 0, g = 0, b = 0, a = 1] = [1, 3, 5, 7].map((at) => (hex.length > at ? parseInt(hex.slice(at, at + 2), 16) / 255 : 1));
  const v = Math.max(r, g, b);
  const range = v - Math.min(r, g, b);
  const h = range === 0 ? 0 : v === r ? ((g - b) / range + 6) % 6 : v === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return { h: h * 60, s: v === 0 ? 0 : range / v, v, a };
}

export function toHex({ h, s, v, a }: Hsva): Hex {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    return byte(v - v * s * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return `#${channel(5)}${channel(3)}${channel(1)}${a < 1 ? byte(a) : ''}`;
}

/** "#6d28d9", "6D28D9", "#abc" or "rgb(109, 40, 217)" as people paste them; null when it is none of these. */
export function readColor(text: string): Hex | null {
  const hex = text.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((digit) => digit + digit).join('')}`;
  if (/^([0-9a-f]{6}|[0-9a-f]{8})$/.test(hex)) return `#${hex}`;
  const rgb = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i.exec(text.trim());
  return rgb ? `#${rgb.slice(1, 4).map((part) => byte(Math.min(255, Number(part)) / 255)).join('')}` : null;
}

/** Easily read text needs 4.5 : 1. */
export const READABLE = 4.5;
export const worstContrast = (color: Hex, against: Hex[]) => Math.min(...against.map((other) => contrast(color, other)));
/** Worth a warning. The designed colours stay just above this. */
export const hardToRead = (value: Hex | null, against: Hex[]) => !!value && against.length > 0 && worstContrast(value, against) < 4.3;

/** The nearest lighter or darker shade that can be read on all of these colours, or null when there is none. */
export function readableShade(color: Hex, against: Hex[]): Hex | null {
  const base = color.slice(0, 7);
  for (let by = 0.02; by <= 1; by += 0.02) {
    for (const next of [lighter(base, -by), lighter(base, by)]) if (worstContrast(next, against) >= READABLE) return next;
  }
  return ['#ffffff', '#10112e'].find((ink) => worstContrast(ink, against) >= READABLE) ?? null;
}

const isColor = (value: unknown): value is Hex => typeof value === 'string' && /^#[0-9a-f]{6}/i.test(value);
const isBackground = (value: unknown): value is Background => typeof value === 'object' && value !== null && 'type' in value && 'overlay_opacity' in value;

/** Colours of a background that text has to be readable on; [] where they are not known: pictures and colours that follow the theme. */
function groundsOf(value: unknown): Hex[] {
  if (isColor(value)) return [value];
  if (!isBackground(value)) return [];
  if (value.type === 'color' && value.color) return [value.color];
  if (value.type === 'gradient' && value.from && value.to) return [value.from, value.to];
  if (value.type === 'image' && value.overlay && value.overlay_opacity >= 60) return [value.overlay];
  return [];
}

/** Which colours a colour field has to stand out from, judged by the fields next to it. */
export function partnersOf(key: string, siblings: Record<string, unknown>): Hex[] {
  // Theme: headings and text sit on pages, cards and soft areas; links, prices and "in stock" on pages and cards.
  if ('soft' in siblings && 'line' in siblings) {
    const grounds = ['page' in siblings ? siblings.page : '#ffffff', ...('surface' in siblings ? [siblings.surface] : [])].flatMap(groundsOf);
    if (key === 'heading' || key === 'text') return [...grounds, ...groundsOf(siblings.soft)];
    return key === 'brand' || key === 'sale' || key === 'success' ? grounds : [];
  }
  if (key === 'text' && isColor(siblings.from)) return siblings.style === 'outline' ? [] : siblings.style === 'gradient' ? [siblings.from, ...groundsOf(siblings.to)] : [siblings.from];
  if (/^(color|text|text_color|title_color|heading_color|highlight_color)$/.test(key)) return groundsOf(siblings.background);
  return [];
}
