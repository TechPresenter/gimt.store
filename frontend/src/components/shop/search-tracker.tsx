'use client';

import { useEffect } from 'react';
import { useConsent } from '@/components/providers/consent';
import { track } from '@/lib/analytics';

/** Reports a search once per term; filters and pages of the same search do not count again. */
export function SearchTracker({ term, results }: { term: string; results: number }) {
  const { isCounting } = useConsent();
  // Once more when the tags start after consent; the shop's own counter knows it by then.
  useEffect(() => track('search', { term, results }), [term, isCounting]);
  return null;
}
