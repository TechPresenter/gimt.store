'use client';

import { Package } from 'lucide-react';
import type { OrderCard, PageMeta } from '@/types/api';
import { Pill } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Pagination } from '@/components/ui/pagination';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { toQuery } from '@/lib/query';
import { routes } from '@/lib/urls';
import { useApi } from '@/lib/use-api';
import { AccountHeading } from './account-shell';
import { LoadError } from './load-error';
import { OrderRow } from './order-row';

const FILTERS = [
  { key: '', label: 'All', statuses: '' },
  { key: 'active', label: 'On the way', statuses: 'placed,processing,packed,shipped,out_for_delivery' },
  { key: 'unpaid', label: 'Payment pending', statuses: 'pending_payment' },
  { key: 'delivered', label: 'Delivered', statuses: 'delivered' },
  { key: 'closed', label: 'Cancelled and returned', statuses: 'cancelled,returned' },
];
const ordersUrl = (status: string, page = 1) => routes.orders + toQuery({ status, page: page > 1 ? page : undefined });

export function OrdersView({ status, page }: { status: string; page: number }) {
  const filter = FILTERS.find((f) => f.key === status) ?? FILTERS[0]!;
  const { data, meta, error, loading, reload } = useApi<OrderCard[], PageMeta>('/account/orders', { status: filter.statuses, page });
  return (
    <>
      <AccountHeading title="My orders" text={meta && !filter.key ? plural(meta.total, 'order') : undefined} />
      <nav aria-label="Filter orders" className="scrollbar-none -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {FILTERS.map((f) => (
          <Pill key={f.key} href={ordersUrl(f.key)} active={f === filter} className="min-h-9">
            {f.label}
          </Pill>
        ))}
      </nav>
      {error ? (
        <LoadError error={error} onRetry={reload} />
      ) : (
        <Card flush aria-busy={loading}>
          {!data ? (
            <div className="space-y-4 p-5">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16" />
              ))}
            </div>
          ) : data.length ? (
            <ul className={cn('divide-y divide-line transition-opacity', loading && 'opacity-60')}>
              {data.map((order) => (
                <OrderRow key={order.order_number} order={order} />
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={<Package />}
              title={filter.key ? 'No orders in this list' : 'No orders yet'}
              text={filter.key ? 'Choose another filter to see your other orders.' : 'When you order something, you can follow it here.'}
              action={filter.key ? <Button href={routes.orders} variant="outline">Show all orders</Button> : <Button href={routes.shop}>Start shopping</Button>}
            />
          )}
        </Card>
      )}
      {meta && <Pagination page={page} totalPages={meta.total_pages} href={(p) => ordersUrl(filter.key, p)} className="mt-6" />}
    </>
  );
}
