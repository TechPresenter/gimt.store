import type { OrderStatus, PaymentStatus, QuoteStatus, ReturnRequest, Review, Shipment } from '@/types/api';

export type Tone = 'brand' | 'blue' | 'mint' | 'amber' | 'rose' | 'gray';
export interface StatusInfo {
  label: string;
  tone: Tone;
}

export const ORDER_STATUS: Record<OrderStatus, StatusInfo & { text: string }> = {
  pending_payment: { label: 'Payment pending', tone: 'amber', text: 'We are waiting for your payment.' },
  placed: { label: 'Placed', tone: 'blue', text: 'We have received your order.' },
  processing: { label: 'Processing', tone: 'brand', text: 'We are getting your items ready.' },
  packed: { label: 'Packed', tone: 'brand', text: 'Your order is packed and waiting for the courier.' },
  shipped: { label: 'Shipped', tone: 'blue', text: 'Your order is on its way.' },
  out_for_delivery: { label: 'Out for delivery', tone: 'amber', text: 'Your order will reach you today.' },
  delivered: { label: 'Delivered', tone: 'mint', text: 'Your order has been delivered.' },
  cancelled: { label: 'Cancelled', tone: 'rose', text: 'This order was cancelled.' },
  returned: { label: 'Returned', tone: 'gray', text: 'This order was returned.' },
};

export const PAYMENT_STATUS: Record<PaymentStatus, StatusInfo> = {
  unpaid: { label: 'Unpaid', tone: 'amber' },
  paid: { label: 'Paid', tone: 'mint' },
  failed: { label: 'Failed', tone: 'rose' },
  partially_refunded: { label: 'Partly refunded', tone: 'blue' },
  refunded: { label: 'Refunded', tone: 'gray' },
};

export const SHIPMENT_STATUS: Record<Shipment['status'], StatusInfo> = {
  packed: { label: 'Packed', tone: 'brand' },
  shipped: { label: 'Shipped', tone: 'blue' },
  in_transit: { label: 'In transit', tone: 'blue' },
  out_for_delivery: { label: 'Out for delivery', tone: 'amber' },
  delivered: { label: 'Delivered', tone: 'mint' },
  failed: { label: 'Delivery failed', tone: 'rose' },
  returned: { label: 'Returned to seller', tone: 'gray' },
};

export const RETURN_STATUS: Record<ReturnRequest['status'], StatusInfo> = {
  requested: { label: 'Requested', tone: 'amber' },
  approved: { label: 'Approved', tone: 'blue' },
  rejected: { label: 'Rejected', tone: 'rose' },
  received: { label: 'Received', tone: 'brand' },
  refunded: { label: 'Refunded', tone: 'mint' },
};

export const QUOTE_STATUS: Record<QuoteStatus, StatusInfo> = {
  new: { label: 'New', tone: 'blue' },
  reviewing: { label: 'Under review', tone: 'amber' },
  quoted: { label: 'Quoted', tone: 'brand' },
  accepted: { label: 'Accepted', tone: 'mint' },
  fulfilled: { label: 'Fulfilled', tone: 'mint' },
  rejected: { label: 'Declined', tone: 'rose' },
  closed: { label: 'Closed', tone: 'gray' },
};

/** In the words for its author. */
export const REVIEW_STATUS: Record<NonNullable<Review['status']>, StatusInfo> = {
  pending: { label: 'Waiting for approval', tone: 'amber' },
  approved: { label: 'Published', tone: 'mint' },
  rejected: { label: 'Not accepted', tone: 'rose' },
};

export const PAYMENT_METHOD = { cashfree: 'Online payment', cod: 'Cash on delivery' } as const;

const STEPS = ['placed', 'processing', 'packed', 'shipped', 'out_for_delivery', 'delivered'] as const satisfies OrderStatus[];

/** Steps for a progress tracker; null for cancelled, returned and unpaid orders, which have no progress to show. */
export function orderSteps(status: OrderStatus): { status: OrderStatus; label: string; done: boolean; current: boolean }[] | null {
  const at = (STEPS as readonly OrderStatus[]).indexOf(status);
  if (at < 0) return null;
  return STEPS.map((step, i) => ({ status: step, label: ORDER_STATUS[step].label, done: i <= at, current: i === at }));
}
