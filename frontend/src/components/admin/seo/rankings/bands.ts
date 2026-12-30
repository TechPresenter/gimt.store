import type { SeoRankingTotals } from '@/types/seo';

const shade = (percent: number) => `color-mix(in srgb, var(--chart-1) ${percent}%, var(--color-surface))`;

/** The followed words by place, each word in one group only. The better the place, the stronger the colour. */
export const BANDS = [
  { key: 'top3', label: 'Places 1–3', color: shade(100), count: (totals: SeoRankingTotals) => totals.top3 },
  { key: 'top10', label: 'Places 4–10', color: shade(68), count: (totals: SeoRankingTotals) => totals.top10 - totals.top3 },
  { key: 'top20', label: 'Places 11–20', color: shade(44), count: (totals: SeoRankingTotals) => totals.top20 - totals.top10 },
  { key: 'top100', label: 'Places 21–100', color: shade(24), count: (totals: SeoRankingTotals) => totals.top100 - totals.top20 },
  { key: 'not_found', label: 'Not shown', color: 'color-mix(in srgb, var(--color-ink-500) 45%, var(--color-surface))', count: (totals: SeoRankingTotals) => totals.not_found },
] as const;

export const place = (value: number | null) => (value === null ? '–' : value.toFixed(1));
