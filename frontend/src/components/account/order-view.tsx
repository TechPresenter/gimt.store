'use client';

import { BookOpenCheck, FileText, MapPin, PackageX, RefreshCw, RotateCcw, Star, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { OrderDetail, OrderItem } from '@/types/api';
import { PriceRows } from '@/components/cart/price-rows';
import { usePayment } from '@/components/checkout/use-payment';
import { Feature } from '@/components/providers/features';
import { useToast } from '@/components/providers/toast';
import { Alert } from '@/components/ui/alert';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { CopyButton } from '@/components/ui/copy-button';
import { EmptyState } from '@/components/ui/empty-state';
import { MediaImage } from '@/components/ui/media-image';
import { Skeleton } from '@/components/ui/skeleton';
import { errorMessage } from '@/lib/api-client';
import { digitalLabel } from '@/lib/digital-label';
import { date, dateTime, inr } from '@/lib/format';
import { T } from '@/lib/i18n';
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, RETURN_STATUS } from '@/lib/order-status';
import { routes } from '@/lib/urls';
import { useApi, useSubmit } from '@/lib/use-api';
import { AddressText } from './address-form';
import { LoadError } from './load-error';
import { CancelDialog, ReturnDialog } from './order-dialogs';
import { OrderSteps, OrderTimeline, ShipmentCard } from './order-progress';
import { orderRows, refundText } from './order-totals';
import { ReviewDialog } from './review-dialog';
import { useReorder } from './use-order-actions';

function ItemRow({ item, onReview, onReturn }: { item: OrderItem; onReview: () => void; onReturn: () => void }) {
  const picture = <MediaImage src={item.image} alt="" width={76} height={76} className="size-19 rounded-lg border border-line object-contain p-1" />;
  return (
    <li className="flex gap-4 py-4 first:pt-0 last:pb-0">
      {item.slug ? (
        <Link href={routes.product(item.slug)} tabIndex={-1} aria-hidden className="shrink-0">
          {picture}
        </Link>
      ) : (
        <span className="shrink-0">{picture}</span>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-4">
          {item.slug ? (
            <Link href={routes.product(item.slug)} className="font-semibold text-ink-900 hover:text-brand-700">
              {item.name}
            </Link>
          ) : (
            <p className="font-semibold text-ink-900">{item.name}</p>
          )}
          <span className="shrink-0 font-bold text-ink-950 tabular-nums">{inr(item.price * item.qty)}</span>
        </div>
        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-ink-500">
          {item.type === 'digital' ? <Badge><T k={digitalLabel(item)} /></Badge> : `${item.qty} × ${inr(item.price)}`}
          {item.returned_qty > 0 && <Badge tone="gray">{item.returned_qty} returned</Badge>}
        </p>
        {(item.can_review || item.can_return) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {item.can_review && (
              <Button size="sm" variant="outline" icon={<Star size={15} aria-hidden />} onClick={onReview}>
                Write a review
              </Button>
            )}
            {item.can_return && (
              <Button size="sm" variant="outline" icon={<RotateCcw size={15} aria-hidden />} onClick={onReturn}>
                Return
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** @param hasGst the seller is registered for GST */
export function OrderView({ orderNumber, hasGst }: { orderNumber: string; hasGst: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const { data: order, error, reload, setData } = useApi<OrderDetail>(`/account/orders/${encodeURIComponent(orderNumber)}`);
  const { pay, dialog } = usePayment();
  const reorder = useReorder();
  const [cancelling, setCancelling] = useState(false);
  const [returning, setReturning] = useState<OrderItem | null>(null);
  const [reviewing, setReviewing] = useState<{ name: string; slug: string } | null>(null);
  const payNow = useSubmit(async () => {
    try {
      const state = await pay(orderNumber);
      if (!state) return;
      // That page confirms the order, hands over the e-books and empties the cart, as after a payment at checkout.
      if (state.status === 'paid') return router.push(routes.checkoutResult(orderNumber));
      if (state.status === 'failed') toast.error('The payment did not go through. You can try again.');
    } catch (cause) {
      toast.error(errorMessage(cause));
    }
    reload();
  });

  if (error?.status === 404) {
    return (
      <>
        <h1 className="sr-only">Order not found</h1>
        <EmptyState icon={<PackageX />} title="We could not find this order" text="It may belong to another account." action={<Button href={routes.orders}>My orders</Button>} />
      </>
    );
  }
  if (error && !order) return <LoadError error={error} onRetry={reload} />;
  if (!order) {
    return (
      <div role="status" aria-label="Loading your order" className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-32 rounded-card" />
        <Skeleton className="h-72 rounded-card" />
      </div>
    );
  }

  const status = ORDER_STATUS[order.status];
  const hasDownloads = order.has_digital && ['paid', 'partially_refunded'].includes(order.payment_status) && order.status !== 'cancelled';
  return (
    <>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-1 text-xl sm:text-2xl">
            Order {order.order_number}
            <CopyButton text={order.order_number} />
            <StatusBadge of={status} />
          </h1>
          <p className="mt-0.5 text-ink-500">Placed on {dateTime(order.created_at)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {order.can_pay && (
            <Button loading={payNow.pending} onClick={() => void payNow.run()}>
              Pay {inr(order.grand_total)}
            </Button>
          )}
          {hasDownloads && (
            <Button href={routes.library} icon={<BookOpenCheck size={17} aria-hidden />}>
              Open e-books
            </Button>
          )}
          {order.invoice_number && (
            <Button variant="outline" href={routes.invoice(order.order_number)} icon={<FileText size={17} aria-hidden />}>
              Invoice
            </Button>
          )}
          <Feature name="reorder">
            <Button variant="outline" loading={reorder.pending} onClick={() => void reorder.run(order)} icon={<RefreshCw size={16} aria-hidden />}>
              Order again
            </Button>
          </Feature>
          {order.can_cancel && (
            <Button variant="outline" onClick={() => setCancelling(true)} icon={<X size={17} aria-hidden />}>
              Cancel order
            </Button>
          )}
        </div>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-5">
          <Card>
            {order.status === 'pending_payment' ? (
              <Alert tone="warning" title={order.payment_status === 'failed' ? 'Your last payment did not go through' : status.text}>
                {order.can_pay
                  ? 'We hold your items for a short time. Pay now to confirm the order.'
                  : order.pay_problem === 'unavailable'
                    ? 'Online payment is not available right now. Please contact us to complete this order.'
                    : 'The time to pay for this order is over. Please order the products again.'}
              </Alert>
            ) : order.status === 'cancelled' || order.status === 'returned' ? (
              <Alert tone="info" title={status.text}>
                {refundText(order)}
              </Alert>
            ) : (
              <>
                {order.address && <OrderSteps status={order.status} />}
                <p className={order.address ? 'mt-5 text-center font-medium text-ink-900 max-sm:text-left' : 'font-medium text-ink-900'}>{order.address ? status.text : 'Your files are in your digital library.'}</p>
              </>
            )}
            {order.shipments.map((shipment) => (
              <div key={shipment.id} className="mt-4">
                <ShipmentCard shipment={shipment} />
              </div>
            ))}
          </Card>

          <Card>
            <CardHeader title="Items" />
            <ul className="divide-y divide-line">
              {order.items.map((item) => (
                <ItemRow key={item.id} item={item} onReview={() => item.slug && setReviewing({ name: item.name, slug: item.slug })} onReturn={() => setReturning(item)} />
              ))}
            </ul>
          </Card>

          {order.returns.length > 0 && (
            <Card>
              <CardHeader title="Returns" />
              <ul className="divide-y divide-line">
                {order.returns.map((r) => (
                  <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-ink-900">
                      {r.qty > 1 && `${r.qty} × `}
                      {r.item_name}
                      <StatusBadge of={RETURN_STATUS[r.status]} />
                    </p>
                    <p className="text-[13px] text-ink-500">
                      {date(r.created_at)} · {r.reason}
                    </p>
                    {r.admin_note && <p className="mt-1 text-[13px]">Our answer: {r.admin_note}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <CardHeader title="Order history" />
            <OrderTimeline events={order.events} />
          </Card>
        </div>

        <aside aria-label="Payment and delivery" className="space-y-5">
          <Card>
            <CardHeader
              title="Payment"
              description={PAYMENT_METHOD[order.payment_method]}
              action={order.payment_method === 'cod' && order.payment_status === 'unpaid' ? order.status !== 'cancelled' && <Badge tone="gray">Pay on delivery</Badge> : <StatusBadge of={PAYMENT_STATUS[order.payment_status]} />}
            />
            <PriceRows rows={orderRows(order)} total={order.grand_total} totalLabel="Total" note={hasGst && order.tax_total > 0 && `Includes ${inr(order.tax_total)} GST`} />
            {order.refunded_total > 0 && (
              <p className="mt-3 flex justify-between rounded-lg bg-soft px-3 py-2 font-medium text-ink-900">
                Refunded <span className="tabular-nums">{inr(order.refunded_total)}</span>
              </p>
            )}
          </Card>
          {order.address && (
            <Card>
              <CardHeader title="Delivery address" icon={<MapPin size={19} />} className="mb-2" />
              <p className="font-semibold text-ink-900">{order.address.name}</p>
              <AddressText address={order.address} />
            </Card>
          )}
          {(order.gstin || order.customer_note) && (
            <Card>
              <CardHeader title="Invoice and note" className="mb-2" />
              {order.gstin && (
                <p>
                  {order.business_name}
                  <br />
                  GSTIN: <span className="font-medium text-ink-900">{order.gstin}</span>
                </p>
              )}
              {order.customer_note && <p className={order.gstin ? 'mt-2' : undefined}>“{order.customer_note}”</p>}
            </Card>
          )}
          <p className="px-1 text-[13px] text-ink-500">
            Need help with this order?{' '}
            <Link href={routes.contact} className="font-semibold text-brand-700 hover:underline">
              Contact us
            </Link>
          </p>
        </aside>
      </div>

      <CancelDialog
        order={order}
        open={cancelling}
        onClose={() => setCancelling(false)}
        onDone={(next) => {
          setCancelling(false);
          setData(next);
        }}
      />
      <ReturnDialog
        orderNumber={order.order_number}
        item={returning}
        onClose={() => setReturning(null)}
        onDone={() => {
          setReturning(null);
          reload();
        }}
      />
      <ReviewDialog
        product={reviewing}
        onClose={() => setReviewing(null)}
        onSaved={() => {
          setReviewing(null);
          reload();
        }}
      />
      {dialog}
    </>
  );
}
