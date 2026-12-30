import type { VisitBatch } from '@/types/analytics';

type Entry = Pick<NonNullable<VisitBatch['arrival']>, 'referrer' | 'tags'>;

/** Where the first page of a load was opened from. */
export function entryOf({ host, searchParams }: URL, referrer: string): Entry {
  const bare = (name = '') => name.replace(/^www\./, '');
  const tags: Entry['tags'] = {};
  if (bare(referrer.split('/')[2]) === bare(host)) return { referrer: '', tags };
  for (const [name, value] of searchParams) {
    if (/^utm_(source|medium|campaign|term|content)$/.test(name) && value) tags[name] = value;
    // A paid click. The value stands for one click of one person, so only that there was one is kept.
    if (/^(gclid|gbraid|wbraid|fbclid|msclkid)$/.test(name)) tags[name] = '1';
  }
  return { referrer: referrer.replace(/[?#].*/, ''), tags };
}
