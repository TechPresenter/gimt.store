import type { PageKind } from '@/types/analytics';

/** First word of the address. */
const KINDS: [PageKind, string][] = [
  ['home', ''],
  ['product', 'product'],
  ['category', 'category'],
  ['listing', 'shop categories collection collections brand brands author exam exams class course ebooks offers wishlist'],
  ['search', 'search'],
  ['cart', 'cart'],
  ['checkout', 'checkout'],
  // Everywhere here people type or see something personal.
  ['account', 'account login register forgot-password reset-password verify-email track-order'],
  ['content', 'about contact help blog partnership policies p bulk-order become-a-vendor'],
];

export const pageKind = (path: string): PageKind => KINDS.find(([, words]) => words.split(' ').includes(path.split('/')[1] ?? ''))?.[0] ?? 'other';
