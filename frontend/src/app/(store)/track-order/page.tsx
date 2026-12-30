import { TrackView } from '@/components/account/track-view';
import { buildMetadata } from '@/lib/seo';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () =>
  buildMetadata({ title: 'Track your order', description: 'See where your GIMT.Store order is with your order number and mobile number or e-mail address.', path: routes.trackOrder, noindex: true });

export default async function TrackOrderPage({ searchParams }: PageProps<'/track-order'>) {
  await requireFeature('order_tracking');
  const { order } = await searchParams;
  return (
    <div className="min-h-[60vh] bg-soft">
      <div className="container-page py-8 sm:py-12">
        <TrackView orderNumber={typeof order === 'string' ? order : ''} />
      </div>
    </div>
  );
}
