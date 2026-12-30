import { OrderView } from '@/components/account/order-view';
import { buildMetadata } from '@/lib/seo';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';

type Props = PageProps<'/account/orders/[number]'>;

export async function generateMetadata({ params }: Props) {
  const { number } = await params;
  return buildMetadata({ title: `Order ${decodeURIComponent(number)}`, path: routes.order(number), noindex: true });
}

export default async function OrderPage({ params }: Props) {
  const [{ number }, { settings }] = await Promise.all([params, getSite()]);
  return <OrderView orderNumber={decodeURIComponent(number)} hasGst={settings.gst_registered} />;
}
