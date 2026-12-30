import type { SeoBacklinks, SeoLinkKind, SeoLinkSource, SeoLinkState } from '@/types/seo';

export const BASE = '/admin/seo/backlinks';

export const STATES = {
  live: { label: 'Still there', tone: 'mint' },
  waiting: { label: 'Not checked yet', tone: 'blue' },
  lost: { label: 'Lost', tone: 'rose' },
  unreachable: { label: 'Could not be checked', tone: 'amber' },
} as const satisfies Record<SeoLinkState, { label: string; tone: 'mint' | 'blue' | 'rose' | 'amber' }>;

export const KINDS: Record<SeoLinkKind, string> = {
  follow: 'Counts',
  nofollow: 'Not counted (nofollow)',
  sponsored: 'Advertising (sponsored)',
  ugc: 'Written by users (ugc)',
};

export const SOURCES: Record<SeoLinkSource, string> = {
  google: 'Search Console',
  bing: 'Bing',
  visits: 'Visitors',
  file: 'Imported file',
  hand: 'Entered by hand',
};

export const linksFrom = (overview: SeoBacklinks, source: SeoLinkSource): number => overview.sources.find(({ name }) => name === source)?.links ?? 0;
