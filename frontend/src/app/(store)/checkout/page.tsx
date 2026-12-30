import { CheckoutView } from '@/components/checkout/checkout-view';
import { buildMetadata } from '@/lib/seo';
import { getSite, requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'Checkout', path: routes.checkout, noindex: true });

export default async function CheckoutPage() {
  await requireFeature('buying');
  const { settings } = await getSite();
  return (
    <div data-clarity-mask="true" className="min-h-[60vh] bg-soft">
      <div className="container-page py-6 sm:py-8">
        <h1 className="mb-5 text-2xl sm:text-[28px]">Checkout</h1>
        <CheckoutView offersWhatsApp={settings.whatsapp_updates} hasGst={settings.gst_registered} />
      </div>
    </div>
  );
}
