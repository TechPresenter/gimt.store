'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/components/providers/auth';
import { useConsent } from '@/components/providers/consent';
import { tagClarity } from '@/lib/analytics';
import { pageKind } from '@/lib/visits/page-kind';

/** Filters for the recordings in Microsoft Clarity: kind of page, and signed in or not. */
export function ClarityTags() {
  const path = usePathname();
  const { status } = useAuth();
  const { isCounting } = useConsent();

  useEffect(() => {
    if (isCounting) tagClarity({ page: pageKind(path) });
  }, [isCounting, path]);
  useEffect(() => {
    if (isCounting && status !== 'loading') tagClarity({ visitor: status === 'member' ? 'signed in' : 'guest' });
  }, [isCounting, status]);
  return null;
}
