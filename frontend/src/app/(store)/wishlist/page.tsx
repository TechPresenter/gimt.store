import { Wishlist } from '@/components/shop/wishlist';
import { Breadcrumbs } from '@/components/ui/breadcrumbs';
import { buildMetadata } from '@/lib/seo';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'Your Wishlist', description: 'Books and study gear you saved for later on GIMT.Store.', path: routes.wishlist, noindex: true });

export default async function WishlistPage() {
  await requireFeature('wishlist');
  return (
    <div className="container-page pt-3 pb-12 sm:pt-4">
      <Breadcrumbs items={[{ name: 'Wishlist', url: routes.wishlist }]} className="mb-3" />
      <Wishlist />
    </div>
  );
}
