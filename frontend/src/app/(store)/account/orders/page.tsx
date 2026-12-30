import { OrdersView } from '@/components/account/orders-view';
import { buildMetadata } from '@/lib/seo';
import { routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'My orders', path: routes.orders, noindex: true });

export default async function OrdersPage({ searchParams }: PageProps<'/account/orders'>) {
  const { status, page } = await searchParams;
  return <OrdersView status={typeof status === 'string' ? status : ''} page={Math.max(1, Number.parseInt(String(page), 10) || 1)} />;
}
