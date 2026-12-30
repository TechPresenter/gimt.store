import { CartView } from '@/components/cart/cart-view';
import { buildMetadata } from '@/lib/seo';
import { getSite, requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'Your cart', path: routes.cart, noindex: true });

export default async function CartPage() {
  await requireFeature('buying');
  const { settings } = await getSite();
  return (
    <div className="container-page py-6 sm:py-8">
      <CartView hasGst={settings.gst_registered} />
    </div>
  );
}
