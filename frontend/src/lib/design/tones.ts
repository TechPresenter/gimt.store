import type { Hex } from '@/types/design';

/**
 * Every purple of the original artwork that belongs to the brand: backgrounds of banners, footer lights, tints.
 * They are written as var(--p-RRGGBB, #RRGGBB); a theme with another brand colour sets these variables, so the artwork follows it.
 */
const ARTWORK =
  // Hero and page headers
  '37369a 4e47b1 5150be 4a4dbb 4560c6 6488dc 8f5fe0 3b2389 6a3fc9 7666e6 a13fd0 3a1d8f 5a2fc0 7b54df a45cf0 241a78 3f3aa8 8d9be8 6f62d8 3d3699 33308f 5550c0 7c4fdc ' +
  // Banner cards
  'a77bf5 6b46d6 8a62ea a855c3 e6dcf6 e2ddf6 1a1666 d9cafd e9dbfd bdb5f7 4b0f9c ' +
  // Exam banner
  '38268a 6340c8 9450e6 7365e8 7343b7 8a47ba b562ee b97fe4 e9ddfb 43298f 7d4ddc a21caf 3730a3 ' +
  // Header
  '2e1a8c 5b14d6 6d28d9 eae5fb cfcde0 ' +
  // Footer
  '5a4bb4 8a34be 6526a2 441e8a 451f8d 6c2cab a342cb d884ff 9b45e0 615e96 7d78b8 54408f 1f1556 0d103a 281a61 7a28c4 a142ca 542496 9c55d9 1e0b4b c4a7fb ' +
  // Tints
  'f3f0fa 7613c4 f9f7fe efe3ff c79cf5 f7f4fe efecf8 f8f6fd f2e4fb f7eefc f8f7fd e9e7f3 dcd0fd f8f5ff e6edfe e8dcfb e4e6fd f0e4fd d9e2fc efe7fe e2ebfe 6420d4 f1ecfc f6e8fb eeeffb f4e6fc f4defc eee0fd f8e5fe ebe6fc e2defc f3e4fb eed6fc ' +
  // E-books and bulk order pages
  '2b1470 5a21c4 8a4df0 c9a7ff 7467dc 8595e4 ' +
  // Headers of content and listing pages
  'f3eefe e6edff ccd8fd dcc6fd f3e8ff b99cf8';

/** Purple button gradients, start and end. They follow the button colours of the theme. */
const BUTTON_FROM = '4a10bf 4d12b5 7a28e0 4d17bf 8c30e8 6a1fd0';
const BUTTON_TO = '6a12e8 6420c8 8c2ee6 4410b5 6d1fc9 8a1be0';
const BUTTON_FROM_HOVER = '3f0da6 410da0';
const BUTTON_TO_HOVER = '5b0ecb 5617b4';

const list = (hexes: string): Hex[] => hexes.split(' ').map((hex) => `#${hex}`);
export const TONES = { artwork: list(ARTWORK), from: list(BUTTON_FROM), to: list(BUTTON_TO), fromHover: list(BUTTON_FROM_HOVER), toHover: list(BUTTON_TO_HOVER) };
const known = new Set(Object.values(TONES).flat());

export const toneName = (hex: Hex) => `--p-${hex.slice(1).toLowerCase()}`;

/** CSS for a colour of the document. Purples of the original design follow the brand colour; all others stay as they are. */
export function tone(hex: string): string {
  const color = hex.toLowerCase();
  return known.has(color) ? `var(${toneName(color)},${color})` : color;
}
