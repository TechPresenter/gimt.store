'use client';

import { BookOpenCheck, Heart, Package, ShoppingBag, Truck } from 'lucide-react';
import Link from 'next/link';
import type { AccountOverview } from '@/types/api';
import { RecentlyViewedRail } from '@/components/store/recently-viewed-rail';
import { useFeatures } from '@/components/providers/features';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ViewAllLink } from '@/components/ui/section-heading';
import { Skeleton } from '@/components/ui/skeleton';
import { api, errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { pathIsOn } from '@/lib/design/features';
import { routes } from '@/lib/urls';
import { useApi, useSubmit } from '@/lib/use-api';
import { AccountHeading } from './account-shell';
import { LoadError } from './load-error';
import { OrderRow } from './order-row';

/** Asks for a new confirmation link; shown until the e-mail address is confirmed. */
export function VerifyNotice({ email }: { email: string }) {
  const toast = useToast();
  const send = useSubmit(async () => {
    try {
      toast.success((await api.post<{ message: string }>('/auth/resend-verification')).message);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  });
  return (
    <Alert
      tone="warning"
      title="Please confirm your e-mail address"
    >
      <p>We have sent a link to {email}. Order updates and e-books go to this address.</p>
      <Button size="sm" variant="outline" loading={send.pending} onClick={() => void send.run()} className="mt-2.5">
        Send link again
      </Button>
    </Alert>
  );
}

export function OverviewView() {
  const features = useFeatures();
  const { data, error, reload } = useApi<AccountOverview>('/account');
  if (error && !data) return <LoadError error={error} onRetry={reload} />;

  const tiles = [
    { label: 'Orders on the way', count: data?.active_order_count, href: `${routes.orders}?status=active`, Icon: Truck, tint: 'bg-tile-1' },
    { label: 'All orders', count: data?.order_count, href: routes.orders, Icon: Package, tint: 'bg-tile-2' },
    { label: 'E-books', count: data?.library_count, href: routes.library, Icon: BookOpenCheck, tint: 'bg-tile-5' },
    { label: 'Wishlist', count: data?.wishlist_count, href: routes.wishlist, Icon: Heart, tint: 'bg-tile-8' },
  ].filter(({ href }) => pathIsOn(features, href));
  return (
    <>
      <AccountHeading title={data ? `Hello, ${data.user.name.split(' ')[0]}` : 'My account'} text="Your orders, e-books and details in one place." />
      <div className="space-y-5">
        {data && !data.user.email_verified && <VerifyNotice email={data.user.email} />}
        <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {tiles.map(({ label, count, href, Icon, tint }) => (
            <li key={label}>
              <Link href={href} className={cn('flex h-full items-center gap-3 rounded-card p-4 transition-shadow hover:shadow-lift sm:gap-4 sm:p-5', tint)}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface text-brand-600 sm:size-12">
                  <Icon size={22} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-2xl leading-tight font-bold text-ink-950">{count ?? '–'}</span>
                  <span className="block text-[13px] leading-tight font-medium text-ink-600">{label}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Card flush>
          <div className="flex items-center justify-between gap-4 border-b border-line px-4 py-3.5 sm:px-5">
            <h2 className="text-base">Recent orders</h2>
            {!!data?.recent_orders.length && <ViewAllLink href={routes.orders}>All orders</ViewAllLink>}
          </div>
          {!data ? (
            <div className="space-y-4 p-5">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : data.recent_orders.length ? (
            <ul className="divide-y divide-line">
              {data.recent_orders.map((order) => (
                <OrderRow key={order.order_number} order={order} />
              ))}
            </ul>
          ) : (
            <EmptyState compact icon={<ShoppingBag />} title="No orders yet" text="Your orders will show up here." action={<Button href={routes.shop}>Start shopping</Button>} />
          )}
        </Card>
        <RecentlyViewedRail className="pt-3" />
      </div>
    </>
  );
}
