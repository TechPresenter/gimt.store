import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { StoreProviders } from '@/components/providers/store-providers';
import { getSite } from '@/lib/site';

export const metadata: Metadata = { title: 'Preview', robots: { index: false, follow: false } };

const NO_ANALYTICS = { ga4_id: '', gtm_id: '', meta_pixel_id: '', clarity_id: '' };

/** Frame of the visual editor: the parts of the shop without its analytics. */
export default async function PreviewLayout({ children }: { children: ReactNode }) {
  const { features } = await getSite();
  return (
    <StoreProviders analytics={NO_ANALYTICS} consent={[]} recognises={false} features={features}>
      {children}
    </StoreProviders>
  );
}
