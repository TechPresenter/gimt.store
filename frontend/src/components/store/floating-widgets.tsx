'use client';

import { usePathname } from 'next/navigation';
import type { FeatureKey } from '@/types/appearance';
import type { FloatingItem, Popup } from '@/types/design';
import { useFeatures } from '@/components/providers/features';
import { isOn } from '@/lib/design/features';
import type { Float } from '@/lib/floating';
import { QUIET_PAGES } from '@/lib/show-rules';
import { FloatingButtons } from './floating-buttons';
import { Popups } from './popups';
import { useShown } from './use-shown';

/** Buttons that belong to a function of the shop. */
const NEEDS: Partial<Record<FloatingItem['kind'], FeatureKey>> = { cart: 'buying', social: 'social_links' };

/** Floating buttons for this visitor, and the popups. */
export function FloatingWidgets({ floats, popups }: { floats: Float[]; popups: Popup[] }) {
  const pathname = usePathname();
  const features = useFeatures();
  const now = useShown(floats);
  if (QUIET_PAGES.test(pathname)) return null;
  return (
    <>
      {now && isOn(features, 'floating_buttons', now.device) && <FloatingButtons device={now.device} floats={now.items.filter(({ kind }) => isOn(features, NEEDS[kind] ?? '', now.device))} />}
      {popups.length > 0 && <Popups popups={popups} pathname={pathname} />}
    </>
  );
}
