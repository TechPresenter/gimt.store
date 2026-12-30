'use client';

import { SearchX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { ErrorState, Loaded, PageSkeleton } from '@/components/admin/kit/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { useAdminData } from '@/lib/admin/use-admin-data';
import type { AdminOrderDetail, AdminOrderRow } from '@/types/admin';
import { OrderDesk } from './order-desk';

/** Id of an order when only its number is known, e.g. in the list of returns. */
export function useOrderId(orderNumber: string | null) {
  const { data, error, reload } = useAdminData<AdminOrderRow[]>(orderNumber && '/orders', { q: orderNumber, per_page: 20 });
  return { id: data?.find((order) => order.order_number === orderNumber)?.id ?? null, missing: !!data && !data.some((order) => order.order_number === orderNumber), error, reload };
}

export function OrderPage({ id }: { id: number }) {
  const order = useAdminData<AdminOrderDetail>(`/orders/${id}`);
  return (
    <Loaded of={order} backHref="/admin/orders">
      {(data) => <OrderDesk key={data.id} order={data} onChange={order.setData} reload={order.reload} />}
    </Loaded>
  );
}

/** /admin/orders/GIMT2456 leads to the page of that order. */
export function OrderByNumber({ number }: { number: string }) {
  const router = useRouter();
  const { id, missing, error, reload } = useOrderId(number);
  useEffect(() => {
    if (id) router.replace(`/admin/orders/${id}`);
  }, [id, router]);

  if (!missing && !error) return <PageSkeleton />;
  return (
    <Card>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <EmptyState icon={<SearchX />} title={`No order #${number}`} text="Check the number, or search by name or phone in the list." action={<Button href="/admin/orders">All orders</Button>} />
      )}
    </Card>
  );
}
