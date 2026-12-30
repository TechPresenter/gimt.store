import type { Tone } from '@/lib/order-status';
import type { SeoIndexing, SeoIndexState, SeoIndexStateCount } from '@/types/seo';
import { STATE_COLORS } from '../overview/share-bar';

/** Groups of the sitemap. */
export const KINDS: Record<string, string> = {
  static: 'Shop pages and lists',
  products: 'Products',
  categories: 'Categories',
  terms: 'Exams, classes and courses',
  brands: 'Brands',
  authors: 'Authors',
  collections: 'Collections',
  posts: 'Blog articles',
  pages: 'Information and landing pages',
};

/** What a state asks of the owner. The colour of a state follows from it. */
export const GROUPS = [
  { key: 'indexed', label: 'In the index', color: STATE_COLORS.good, tone: 'mint' },
  { key: 'high', label: 'Kept out by a problem', color: STATE_COLORS.poor, tone: 'rose' },
  { key: 'medium', label: 'Left out by Google', color: STATE_COLORS.fair, tone: 'amber' },
  { key: 'low', label: 'Not visited yet', color: 'var(--color-blue-ink)', tone: 'blue' },
  { key: 'waiting', label: 'Not checked yet', color: STATE_COLORS.open, tone: 'gray' },
] as const satisfies { key: string; label: string; color: string; tone: Tone }[];

export const groupOf = ({ state, severity }: Pick<SeoIndexStateCount, 'state' | 'severity'>) => GROUPS.find(({ key }) => key === (severity ?? state)) ?? GROUPS[4];

export const stateOf = (states: SeoIndexing['states'], state: SeoIndexState) => states.find((one) => one.state === state);
