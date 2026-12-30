'use client';

import { BookOpenCheck, CircleCheckBig, CircleX, Clock3, PackageX, ReceiptText, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { LibraryItem, OrderDetail } from '@/types/api';
import { DownloadButton } from '@/components/account/download-button';
import { orderRows, refundText } from '@/components/account/order-totals';
import { useReorder } from '@/components/account/use-order-actions';
import { PriceRows } from '@/components/cart/price-rows';
import { useAuth, useRequireAuth } from '@/components/providers/auth';
import { useCart } from '@/components/providers/cart';
import { Feature } from '@/components/providers/features';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { track } from '@/lib/analytics';
import { errorMessage } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { digitalLabel } from '@/lib/digital-label';
import { inr } from '@/lib/format';
import { T } from '@/lib/i18n';
import { routes } from '@/lib/urls';
import { useApi, useSubmit } from '@/lib/use-api';
import { usePayment, verifyPayment } from './use-payment';

const POLL_MS = 2000;
const POLLS = 4;

function Headline({ Icon, tone, title, children }: { Icon: LucideIcon; tone: 'mint' | 'amber' | 'rose'; title: string; children: ReactNode }) {
  const circle = { mint: 'bg-mint-soft text-mint', amber: 'bg-amber-soft text-amber-ink', rose: 'bg-rose-soft text-rose' }[tone];
  return (
    <div className="text-center">
      <span className={cn('mx-auto flex size-20 animate-fade-up items-center justify-center rounded-full', circle)}>
        <Icon size={40} aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl sm:text-[30px]">{title}</h1>
      <div className="mx-auto mt-2 max-w-lg text-[15px]">{children}</div>
    </div>
  );
}

function Ebooks({ orderNumber }: { orderNumber: string }) {
  const { data, reload } = useApi<LibraryItem[]>('/account/library');
  const items = data?.filter((i) => i.order_number === orderNumber);
  return (
    <Card>
      <CardHeader
        title="Your e-books are ready"
        icon={<BookOpenCheck size={20} />}
        description="Download now, or any time later from your library."
        action={
          <Button size="sm" variant="ghost" href={routes.library}>
            My e-books
          </Button>
        }
      />
      {items ? (
        <ul className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.entitlement_id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              <p className="min-w-0 flex-1 basis-48 font-semibold text-ink-900">{item.product.name}</p>
              <div className="flex flex-wrap gap-2">
                {item.files.length ? (
                  item.files.map((file) => <DownloadButton key={file.id} item={item} file={file} onStarted={reload} />)
                ) : (
                  <span className="text-[13px] text-ink-500">The files are being prepared.</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Skeleton className="h-10" />
      )}
    </Card>
  );
}

function Receipt({ order }: { order: OrderDetail }) {
  const isPaid = order.payment_status !== 'unpaid' && order.payment_status !== 'failed';
  const isDue = order.can_pay || (order.payment_method === 'cod' && order.status !== 'cancelled');
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex flex-wrap items-center">
            Order {order.order_number}
            <CopyButton text={order.order_number} />
          </span>
        }
        icon={<ReceiptText size={20} />}
        className="mb-2"
      />
      <ul className="divide-y divide-line">
        {order.items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 py-3">
            <MediaImage src={item.image} alt="" width={52} height={52} className="size-13 rounded-lg border border-line object-contain p-1" />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-[13px] font-semibold text-ink-900">{item.name}</p>
              <p className="text-xs text-ink-500">{item.type === 'digital' ? <T k={digitalLabel(item)} /> : `Quantity ${item.qty}`}</p>
            </div>
            <span className="text-sm font-semibold text-ink-900 tabular-nums">{inr(item.price * item.qty)}</span>
          </li>
        ))}
      </ul>
      <PriceRows className="mt-3 border-t border-line pt-4" rows={orderRows(order)} total={order.grand_total} totalLabel={isPaid ? 'Paid' : isDue ? 'To pay' : 'Total'} />
    </Card>
  );
}

export function OrderResult({ orderNumber }: { orderNumber: string }) {
  const user = useRequireAuth();
  const { error: authError, refresh } = useAuth();
  const toast = useToast();
  const { load } = useCart();
  const { pay, dialog } = usePayment();
  const { data: order, error, reload } = useApi<OrderDetail>(user && orderNumber ? `/account/orders/${encodeURIComponent(orderNumber)}` : null);
  const reorder = useReorder();
  const [polls, setPolls] = useState(0);
  const cartRefreshed = useRef(false);

  const isOpen = order?.status === 'pending_payment';
  const confirmed = !!order && !isOpen && order.status !== 'cancelled';
  const checking = isOpen && order.payment_status !== 'failed' && polls < POLLS;

  // Cashfree may need a moment to report a payment, so ask a few times before calling it pending.
  useEffect(() => {
    if (!checking) return;
    const timer = setTimeout(
      () => {
        verifyPayment(orderNumber).then(
          (state) => {
            if (state.status !== 'unpaid' || state.order_status !== 'pending_payment') reload();
            setPolls((n) => n + 1);
          },
          () => setPolls((n) => n + 1),
        );
      },
      polls ? POLL_MS : 0,
    );
    return () => clearTimeout(timer);
  }, [checking, polls, orderNumber, reload]);

  useEffect(() => {
    if (!confirmed) return;
    track('purchase', { order });
    if (cartRefreshed.current) return;
    cartRefreshed.current = true;
    void load();
  }, [confirmed, order, load]);

  const retry = useSubmit(async () => {
    try {
      if ((await pay(orderNumber)) === null) return;
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
    setPolls(0);
    reload();
  });

  if (!orderNumber || error?.status === 404) {
    return (
      <>
        <h1 className="sr-only">Order not found</h1>
        <EmptyState icon={<PackageX />} title="We could not find this order" text="Your orders are listed in your account." action={<Button href={routes.orders}>My orders</Button>} />
      </>
    );
  }
  const problem = authError ?? error?.message;
  if (problem && !order) {
    return (
      <>
        <h1 className="mb-4 text-2xl">Your order</h1>
        <Alert
          tone="error"
          title="We could not load your order"
          action={
            <Button size="sm" variant="outline" onClick={() => (authError ? void refresh() : reload())}>
              Try again
            </Button>
          }
        >
          {problem}
        </Alert>
      </>
    );
  }
  if (!order) {
    return (
      <div role="status" className="flex flex-col items-center py-16">
        <Spinner size={36} />
        <h1 className="mt-5 text-xl">Loading your order…</h1>
      </div>
    );
  }

  const buttons = (primary: ReactNode) => (
    <div className="flex flex-wrap justify-center gap-3">
      {primary}
      <Button size="lg" variant="outline" href={routes.order(order.order_number)}>
        Order details
      </Button>
    </div>
  );
  const payAgain = (
    <Button size="lg" loading={retry.pending} onClick={() => void retry.run()}>
      Pay {inr(order.grand_total)}
    </Button>
  );
  const orderAgain = (
    <Feature name="reorder">
      <Button size="lg" loading={reorder.pending} onClick={() => void reorder.run(order)}>
        Order again
      </Button>
    </Feature>
  );
  const checkAgain = (
    <p className="text-center">
      <Button variant="ghost" onClick={() => setPolls(0)}>
        I have paid, check again
      </Button>
    </p>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {confirmed ? (
        <>
          <Headline Icon={CircleCheckBig} tone="mint" title={`Thank you, ${order.contact_name.split(' ')[0]}!`}>
            Your order <strong className="text-ink-900">{order.order_number}</strong> is confirmed. We have sent the details to {order.contact_email}.
          </Headline>
          {order.has_digital && <Ebooks orderNumber={order.order_number} />}
          {order.address && (
            <Alert tone="info" title="What happens next">
              We pack your order and send you the tracking number by e-mail as soon as it leaves.
              {order.payment_method === 'cod' && ` Please keep ${inr(order.grand_total)} ready in cash for the delivery person.`}
            </Alert>
          )}
          {buttons(
            <Button size="lg" href={routes.shop}>
              Continue shopping
            </Button>,
          )}
        </>
      ) : order.status === 'cancelled' ? (
        <>
          <Headline Icon={CircleX} tone="rose" title="This order was cancelled">
            {refundText(order) ?? 'Nothing was charged. You can order the same products again.'}
          </Headline>
          {buttons(orderAgain)}
        </>
      ) : order.pay_problem === 'unavailable' && !checking ? (
        <>
          <Headline Icon={Clock3} tone="amber" title="Online payment is not available right now">
            If you have already paid, please wait: once your bank tells us, we confirm the order or return your money. Otherwise please contact us to complete this order.
          </Headline>
          {buttons(
            <Button size="lg" href={routes.contact}>
              Contact us
            </Button>,
          )}
          {checkAgain}
        </>
      ) : !order.can_pay && !checking ? (
        <>
          <Headline Icon={CircleX} tone="rose" title="The time to pay for this order is over">
            If you have already paid, please wait before you order again: once your bank tells us, we confirm the order or return your money. Otherwise you can order the products again.
          </Headline>
          {buttons(orderAgain)}
          {order.payment_status !== 'failed' && checkAgain}
        </>
      ) : order.payment_status === 'failed' ? (
        <>
          <Headline Icon={CircleX} tone="rose" title="Your payment did not go through">
            Your items are still held for you. Try again with the same or another payment method. If money left your account, your bank returns it.
          </Headline>
          {buttons(payAgain)}
        </>
      ) : (
        <>
          <Headline Icon={Clock3} tone="amber" title={checking ? 'Checking your payment…' : 'We are waiting for your payment'}>
            {checking
              ? 'Please keep this page open. This takes a few seconds.'
              : 'If you have already paid, do not pay again: we confirm the order as soon as your bank tells us. Otherwise you can pay now.'}
          </Headline>
          {!checking && (
            <>
              {buttons(payAgain)}
              {checkAgain}
            </>
          )}
        </>
      )}
      <Receipt order={order} />
      {dialog}
    </div>
  );
}
