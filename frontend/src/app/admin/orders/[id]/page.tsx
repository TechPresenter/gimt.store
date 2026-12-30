import type { Metadata } from 'next';
import { OrderByNumber, OrderPage } from '@/components/admin/ops/orders/order-page';

export const metadata: Metadata = { title: 'Order' };
/** Takes the id, or an order number such as GIMT2456. */
export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return /^\d+$/.test(id) ? <OrderPage key={id} id={Number(id)} /> : <OrderByNumber number={decodeURIComponent(id)} />;
}
