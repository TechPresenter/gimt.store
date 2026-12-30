import type { BannerItem, BannerLook, Hex, Tint } from '@/types/design';
import { toned, type Designed } from '@/lib/design/paint';
import { tone } from '@/lib/design/tones';

/**
 * Colours and artwork of the six banner designs in every place where a banner can stand. Purples follow the brand colour of
 * the theme (see toned), the other colours belong to the picture.
 */
export interface Picture {
  src: string;
  width: number;
  height: number;
}

export const DARK_INK = 'var(--color-ink-950)';
const WHITE = '#ffffff';
const DESK: Picture = { src: '/images/hero/desk.webp', width: 1079, height: 861 };
const CAMPUS: Picture = { src: '/images/promo/institution.webp', width: 737, height: 406 };
const STUDENT: Picture = { src: '/images/hero/student.webp', width: 967, height: 852 };
const THUMBS_UP: Picture = { src: '/images/exam/student-thumbs-up.webp', width: 1062, height: 814 };
const EBOOKS: Picture = { src: '/images/trio/ebooks.webp', width: 720, height: 573 };
const SCHOOL: Picture = { src: '/images/trio/back-to-school.webp', width: 767, height: 565 };
const STEM: Picture = { src: '/images/trio/stem.webp', width: 835, height: 579 };
const EXAM_STACK: Picture = { src: '/images/promo/exam-stack.webp', width: 490, height: 437 };

export const CHIP_TINTS: Record<Tint, readonly [surface: string, square: string]> = {
  pink: ['#fde3ef', '#ea1c77'],
  lilac: ['#ebe4fe', 'var(--color-brand-500)'],
  mint: ['#ddf8f1', '#0f9d6c'],
  blue: ['#dfe8ff', '#1a6fe8'],
  peach: ['#fde9dd', '#ef7a14'],
  violet: ['#e5dcfd', 'var(--p-6420d4,#6420d4)'],
};

export interface HeroLook {
  backdrop: string;
  /** Soft light behind the artwork. */
  glow: string;
  /** Stands in the middle of the artwork. */
  centre: Picture | null;
  /** Fills the right edge. */
  side: Picture;
  /** Crown and sparks around the head. */
  doodles?: boolean;
  /** Stand in for empty colours of an own background. */
  designed: Designed;
}
const hero = (backdrop: string, glow: string, centre: Picture | null, from: Hex, to: Hex, more: Partial<HeroLook> = {}): HeroLook => ({
  backdrop: toned(`linear-gradient(90deg,${backdrop})`),
  glow: toned(`radial-gradient(closest-side,${glow},transparent)`),
  centre,
  side: DESK,
  designed: { color: toned(from), from: toned(from), to: toned(to) },
  ...more,
});

export const HERO_LOOKS: Record<BannerLook, HeroLook> = {
  student: hero('#37369a,#4e47b1 22%,#5150be 38%,#4a4dbb 58%,#4560c6 74%,#6488dc 88%', '#8f5fe0', STUDENT, '#37369a', '#6488dc', { doodles: true }),
  exam: hero('#3b2389,#6a3fc9 50%,#7666e6', '#a13fd0', THUMBS_UP, '#3b2389', '#7666e6', { doodles: true }),
  ebooks: hero('#3a1d8f,#5a2fc0 45%,#7b54df', '#a45cf0', EBOOKS, '#3a1d8f', '#7b54df'),
  school: hero('#17357f,#1f55ab 48%,#4a83d6', '#2f8fd8', SCHOOL, '#17357f', '#4a83d6'),
  stem: hero('#1c2c80,#2a52b5 45%,#5b8fe0', '#3f9be0', STEM, '#1c2c80', '#5b8fe0'),
  institution: hero('#241a78,#3f3aa8 48%,#8d9be8', '#6f62d8', null, '#241a78', '#8d9be8', { side: CAMPUS }),
};

interface CardLook {
  card: string;
  title: string;
  text: string;
  picture: Picture;
  designed: Designed;
}

const PROMO_EXAM: CardLook = {
  card: 'linear-gradient(100deg,#15508f,#1d68ae 55%,#3f97d4)',
  title: WHITE,
  text: WHITE,
  picture: EXAM_STACK,
  designed: { color: '#1d68ae', from: '#15508f', to: '#3f97d4' },
};
const PROMO_SCHOOL: CardLook = {
  card: 'linear-gradient(100deg,#d8eaac,#d0eab2 55%,#aadfa8)',
  title: DARK_INK,
  text: DARK_INK,
  picture: { src: '/images/promo/back-to-school.webp', width: 629, height: 457 },
  designed: { color: '#d0eab2', from: '#d8eaac', to: '#aadfa8' },
};
export const PROMO_LOOKS: Record<BannerLook, CardLook> = {
  student: PROMO_SCHOOL,
  exam: PROMO_EXAM,
  ebooks: {
    card: toned('radial-gradient(45% 90% at 60% 45%,#a77bf5 0%,transparent 100%),linear-gradient(100deg,#6b46d6,#8a62ea 50%,#a855c3)'),
    title: WHITE,
    text: WHITE,
    picture: { src: '/images/promo/ebook-tablet.webp', width: 463, height: 406 },
    designed: { color: toned('#6b46d6'), from: toned('#6b46d6'), to: toned('#a855c3') },
  },
  school: PROMO_SCHOOL,
  stem: { card: 'linear-gradient(100deg,#d5ecfb,#a9d5f5)', title: DARK_INK, text: DARK_INK, picture: STEM, designed: { color: '#c2e2f9', from: '#d5ecfb', to: '#a9d5f5' } },
  institution: {
    card: toned('linear-gradient(100deg,#e6dcf6,#e2ddf6 45%,#a9d5fd)'),
    title: toned('#1a1666'),
    text: DARK_INK,
    picture: CAMPUS,
    designed: { color: toned('#e2ddf6'), from: toned('#e6dcf6'), to: '#a9d5fd' },
  },
};

interface TrioLook extends CardLook {
  cta: 'purple' | 'white';
  check: string;
}
const TRIO_EBOOKS: TrioLook = {
  card: toned('radial-gradient(45% 90% at 92% 8%,#accbfc 0%,transparent 100%),linear-gradient(110deg,#d9cafd,#e9dbfd 45%,#bdb5f7)'),
  title: toned('#4b0f9c'),
  text: DARK_INK,
  cta: 'purple',
  check: 'var(--color-brand-700)',
  picture: EBOOKS,
  designed: { color: toned('#e9dbfd'), from: toned('#d9cafd'), to: toned('#bdb5f7') },
};
const TRIO_SCHOOL: TrioLook = {
  card: 'linear-gradient(rgb(255 255 255/0.22) 1px,transparent 1px) 0 0/36px 36px,linear-gradient(90deg,rgb(255 255 255/0.22) 1px,transparent 1px) 0 0/36px 36px,linear-gradient(110deg,#fde9ad,#fdf3c6 50%,#fde39a)',
  title: DARK_INK,
  text: DARK_INK,
  cta: 'white',
  check: 'var(--color-amber-ink)',
  picture: SCHOOL,
  designed: { color: '#fdf3c6', from: '#fde9ad', to: '#fde39a' },
};
const TRIO_STEM: TrioLook = {
  card: 'radial-gradient(45% 90% at 42% 40%,#daf0fe 0%,transparent 100%),linear-gradient(110deg,#c2e5fd,#b9e0fa 50%,#96c8f0)',
  title: DARK_INK,
  text: DARK_INK,
  cta: 'purple',
  check: 'var(--color-brand-700)',
  picture: STEM,
  designed: { color: '#b9e0fa', from: '#c2e5fd', to: '#96c8f0' },
};
export const TRIO_LOOKS: Record<BannerLook, TrioLook> = {
  student: TRIO_SCHOOL,
  exam: { ...TRIO_EBOOKS, picture: EXAM_STACK },
  ebooks: TRIO_EBOOKS,
  school: TRIO_SCHOOL,
  stem: TRIO_STEM,
  institution: { ...TRIO_STEM, picture: CAMPUS },
};

/** The wide banner: the exam design has its own drawing, the others take the colours and the picture of the hero. */
export const WIDE_EXAM = {
  wide: toned(
    'radial-gradient(18% 75% at 31% 52%,#b562ee 0%,transparent 100%),radial-gradient(14% 70% at 93% 62%,#b97fe4 0%,transparent 100%),linear-gradient(90deg,#38268a,#6340c8 28%,#9450e6 49%,#7365e8 70%,#7343b7 86%,#8a47ba)',
  ),
  phone: toned('linear-gradient(165deg,#38268a,#6340c8 40%,#9450e6 75%,#7343b7)'),
  designed: { color: toned('#6340c8'), from: toned('#38268a'), to: toned('#9450e6') },
};

/** Artwork and gradient of the eight fixed categories. An admin's own picture wins. */
const CATEGORY_LOOKS: Record<string, { image: string; from: Hex; to: Hex }> = {
  'books-textbooks': { image: 'books', from: '#feeee0', to: '#f4e6fc' },
  'ebooks-digital-learning': { image: 'ebooks', from: '#f4defc', to: '#eee0fd' },
  'school-college-stationery': { image: 'stationery', from: '#f8e5fe', to: '#ebe6fc' },
  'art-craft-supplies': { image: 'art', from: '#fdecec', to: '#fcefdf' },
  'student-essentials': { image: 'essentials', from: '#dfecff', to: '#cfe0fb' },
  'stem-educational-kits': { image: 'stem', from: '#fff0e2', to: '#fcefdc' },
  'educational-electronics': { image: 'electronics', from: '#fdf3e4', to: '#e2defc' },
  'office-institutional-supplies': { image: 'office', from: '#f3e4fb', to: '#eed6fc' },
};
export const tileGradient = (from: string, to: string) => `linear-gradient(to bottom right in oklab,${from},${to})`;
export function categoryLook(slug: string, image: string | null): { image: string | null; background: string } {
  const look = CATEGORY_LOOKS[slug];
  return {
    image: image ?? (look ? `/images/categories/${look.image}.webp` : null),
    background: look ? tileGradient(tone(look.from), tone(look.to)) : tileGradient('var(--color-tile-1)', 'var(--color-tile-2)'),
  };
}

/** Tints for tiles without a colour of their own. */
export const TILE_TINTS = [1, 2, 8, 5, 3, 9].map((n) => `var(--color-tile-${n})`);
export const tileTint = (at: number) => TILE_TINTS[at % TILE_TINTS.length];

/** A photo as background replaces the artwork of the design, unless the banner has pictures of its own. */
export const artworkOf = (own: string | null, designed: Picture | null, background: BannerItem['background'], size: { width: number; height: number }): Picture | null =>
  own ? { src: own, ...size } : background?.type === 'image' && background.image ? null : designed;
