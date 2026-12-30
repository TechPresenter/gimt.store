import type { CSSProperties } from 'react';
import type { Background, Hex, LocalTime } from '@/types/design';
import { inkOn } from './color';
import { tone } from './tones';

/** CSS colours that stand for the empty colours of a background. */
export interface Designed {
  color: string;
  from: string;
  to: string;
}
/** Behind a section: the soft tint of the theme. */
export const SOFT: Designed = { color: 'var(--color-band)', from: 'var(--color-haze)', to: 'var(--color-band)' };

/** Every purple in a piece of CSS follows the brand colour. */
export const toned = (css: string) => css.replace(/#[0-9a-f]{6}\b/g, tone);

/** Whether text on this colour has to be white. */
export const isDark = (hex: Hex) => inkOn(hex) === '#ffffff';

/** CSS background for a colour or a gradient. Pictures are drawn by <Backdrop>. */
export function paint({ type, color, from, to, angle }: Background, designed: Designed = SOFT): string | undefined {
  if (type === 'color') return color ? tone(color) : designed.color;
  if (type === 'gradient') return `linear-gradient(${angle}deg in oklab,${from ? tone(from) : designed.from},${to ? tone(to) : designed.to})`;
  return undefined;
}

/**
 * Colours of a bar such as the header or the menu. The designed hover colours suit its designed text; when the text turns
 * from dark to light or back, --bar-hover replaces them.
 */
export const barStyle = (background: Background, text: Hex, designed: Designed, designedDark = false) =>
  ({
    background: paint(background, designed),
    color: tone(text),
    '--bar-hover': isDark(text) === designedDark ? undefined : `var(--color-${designedDark ? 'sun-400' : 'brand-700'})`,
  }) as CSSProperties;

/** Local times of the document are Indian time. */
export const indianTime = (time: LocalTime) => new Date(`${time}:00+05:30`);

interface Scheduled {
  hidden?: boolean;
  starts_at: LocalTime | null;
  ends_at: LocalTime | null;
}
/** Not hidden and inside its dates. */
export function isLive({ hidden, starts_at, ends_at }: Scheduled, now = Date.now()): boolean {
  return !hidden && (!starts_at || indianTime(starts_at).getTime() <= now) && (!ends_at || indianTime(ends_at).getTime() > now);
}
