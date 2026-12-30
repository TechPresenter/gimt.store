import type { SeoFieldNumber, SeoMetric } from '@/types/seo';

export type Rating = 'good' | 'fair' | 'poor';

/** Google's limits: up to `good` is good, above `poor` is poor. */
export const METRICS: Record<SeoMetric, { label: string; text: string; good: number; poor: number }> = {
  lcp: { label: 'Main content visible', text: 'Largest Contentful Paint (LCP)', good: 2500, poor: 4000 },
  inp: { label: 'Reaction to a tap', text: 'Interaction to Next Paint (INP)', good: 200, poor: 500 },
  cls: { label: 'Things jump around', text: 'Cumulative Layout Shift (CLS)', good: 0.1, poor: 0.25 },
  fcp: { label: 'First content visible', text: 'First Contentful Paint (FCP)', good: 1800, poor: 3000 },
  ttfb: { label: 'Server answers', text: 'Time to First Byte (TTFB)', good: 800, poor: 1800 },
  tbt: { label: 'Blocked while loading', text: 'Total Blocking Time (TBT)', good: 200, poor: 600 },
  si: { label: 'Page looks complete', text: 'Speed Index', good: 3400, poor: 5800 },
};
/** The three that Google uses for ranking. */
export const CORE: SeoMetric[] = ['lcp', 'inp', 'cls'];
export const ALL = Object.keys(METRICS) as SeoMetric[];

export const ratingOf = (metric: SeoMetric, value: number): Rating => (value <= METRICS[metric].good ? 'good' : value <= METRICS[metric].poor ? 'fair' : 'poor');

export function valueText(metric: SeoMetric, value: number): string {
  if (metric === 'cls') return value.toFixed(2);
  return value >= 1000 ? `${(value / 1000).toFixed(1)} s` : `${Math.round(value)} ms`;
}

export const RATINGS = {
  good: { label: 'Good', tone: 'mint' },
  fair: { label: 'Could be better', tone: 'amber' },
  poor: { label: 'Poor', tone: 'rose' },
} as const satisfies Record<Rating, { label: string; tone: 'mint' | 'amber' | 'rose' }>;

export const LIGHTHOUSE = { good: 90, fair: 50 };

/** The names the reports of real visitors use for the same three. */
export const FIELD_RATING: Record<SeoFieldNumber['rating'], Rating> = { good: 'good', middling: 'fair', poor: 'poor' };
