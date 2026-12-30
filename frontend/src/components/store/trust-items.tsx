import { BadgePercent, Headphones, Landmark, RefreshCw, ShieldCheck, Truck, type LucideIcon } from 'lucide-react';
import type { SiteSettings } from '@/types/api';
import type { ReactNode } from 'react';
import { T } from '@/lib/i18n';
import { inr } from '@/lib/format';

export interface TrustItem {
  key: string;
  Icon: LucideIcon;
  title: ReactNode;
  text: ReactNode;
}

/** Service promises, worded from the store settings. */
export const trustItems = (s: Pick<SiteSettings, 'free_shipping_above' | 'support_hours'>): TrustItem[] => [
  { key: 'shipping', Icon: Truck, title: <T k="trust.shipping" />, text: <T k="trust.shippingText" vars={{ amount: inr(s.free_shipping_above) }} /> },
  { key: 'genuine', Icon: ShieldCheck, title: <T k="trust.genuine" />, text: <T k="trust.genuineText" /> },
  { key: 'returns', Icon: RefreshCw, title: <T k="trust.returns" />, text: <T k="trust.returnsText" /> },
  { key: 'support', Icon: Headphones, title: <T k="trust.support" />, text: s.support_hours },
  { key: 'bulk', Icon: Landmark, title: <T k="trust.bulk" />, text: <T k="trust.bulkText" /> },
  { key: 'offers', Icon: BadgePercent, title: <T k="trust.offers" />, text: <T k="trust.offersText" /> },
];
