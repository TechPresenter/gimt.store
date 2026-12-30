'use client';

import type { ReactNode } from 'react';
import type { SiteSettings } from '@/types/api';
import type { SiteFeatures } from '@/types/appearance';
import type { ConsentGroup } from '@/lib/consent';
import { AuthProvider } from './auth';
import { CartProvider } from './cart';
import { ConsentProvider } from './consent';
import { FeaturesProvider } from './features';
import { WishlistProvider } from './wishlist';

interface StoreProvidersProps {
  analytics: SiteSettings['analytics'];
  /** Groups of tags and scripts that wait for consent. */
  consent: ConsentGroup[];
  /** Visitors are also asked whether they may be known again. */
  recognises: boolean;
  features: SiteFeatures;
  children: ReactNode;
}

/** Everything the storefront needs. The admin area only has the ToastProvider from the root layout. */
export function StoreProviders({ analytics, consent, recognises, features, children }: StoreProvidersProps) {
  return (
    <FeaturesProvider features={features}>
      <ConsentProvider ids={analytics} inUse={consent} recognises={recognises}>
        <AuthProvider>
          <CartProvider>
            <WishlistProvider>{children}</WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </ConsentProvider>
    </FeaturesProvider>
  );
}
