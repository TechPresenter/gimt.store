'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import type { VisitCounting } from '@/types/analytics';
import { useConsent } from '@/components/providers/consent';
import { pageChanged, recogniseVisitor, startCounting } from '@/lib/visits';

/** The shop's own visitor statistics (lib/visits). Counts everybody the same way, whatever they answered about cookies. */
export function VisitCounter({ counting: { recognise_returning, skips_staff } }: { counting: VisitCounting }) {
  const path = usePathname();
  const { allows } = useConsent();
  const mayRecognise = recognise_returning && allows.includes('analytics');

  useEffect(() => recogniseVisitor(mayRecognise), [mayRecognise]);
  useEffect(() => startCounting(skips_staff), [skips_staff]);
  useEffect(() => pageChanged(), [path]);
  return null;
}
