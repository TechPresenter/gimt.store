import { OrderResult } from '@/components/checkout/order-result';
import { buildMetadata } from '@/lib/seo';

export const generateMetadata = () => buildMetadata({ title: 'Your order', path: '/checkout/result', noindex: true });

export default async function CheckoutResultPage({ searchParams }: PageProps<'/checkout/result'>) {
  const { order } = await searchParams;
  return (
    <div data-clarity-mask="true" className="min-h-[60vh] bg-soft">
      <div className="container-page py-8 sm:py-12">
        <OrderResult orderNumber={typeof order === 'string' ? order.trim() : ''} />
      </div>
    </div>
  );
}
