import { ORDER_STATUS, PAYMENT_STATUS, QUOTE_STATUS, RETURN_STATUS, SHIPMENT_STATUS, type StatusInfo } from '@/lib/order-status';
import type { CourierStatus } from '@/types/admin';

const onOff = (on: string, off: string): Record<'true' | 'false', StatusInfo> => ({ true: { label: on, tone: 'mint' }, false: { label: off, tone: 'gray' } });

/** Label and colour of every status the admin API can return. Order colours follow the dashboard design. */
export const STATUS_SETS = {
  order: {
    ...ORDER_STATUS,
    processing: { label: 'Processing', tone: 'amber' },
    pending_payment: { label: 'Payment pending', tone: 'gray' },
    shipped: { label: 'Shipped', tone: 'mint' },
    out_for_delivery: { label: 'Out for delivery', tone: 'blue' },
  },
  payment: PAYMENT_STATUS,
  shipment: SHIPMENT_STATUS,
  /** Parcels booked with a shipping partner. */
  courier: {
    booking: { label: 'Being booked', tone: 'gray' },
    unclear: { label: 'Not confirmed', tone: 'amber' },
    refused: { label: 'Refused', tone: 'rose' },
    booked: { label: 'Booked', tone: 'brand' },
    picked_up: { label: 'Picked up', tone: 'blue' },
    in_transit: { label: 'In transit', tone: 'blue' },
    out_for_delivery: { label: 'Out for delivery', tone: 'amber' },
    failed: { label: 'Delivery failed', tone: 'rose' },
    coming_back: { label: 'Coming back', tone: 'rose' },
    cancelling: { label: 'Being cancelled', tone: 'amber' },
    delivered: { label: 'Delivered', tone: 'mint' },
    returned: { label: 'Back at the shop', tone: 'gray' },
    cancelled: { label: 'Cancelled', tone: 'gray' },
    lost: { label: 'Lost or damaged', tone: 'rose' },
  } satisfies Record<CourierStatus, StatusInfo>,
  return: RETURN_STATUS,
  quote: QUOTE_STATUS,
  transaction: {
    created: { label: 'Started', tone: 'gray' },
    pending: { label: 'Pending', tone: 'amber' },
    success: { label: 'Successful', tone: 'mint' },
    failed: { label: 'Failed', tone: 'rose' },
    expired: { label: 'Expired', tone: 'gray' },
    refunded: { label: 'Refunded', tone: 'blue' },
  },
  refund: {
    pending: { label: 'Pending', tone: 'amber' },
    success: { label: 'Refunded', tone: 'mint' },
    failed: { label: 'Failed', tone: 'rose' },
  },
  product: {
    draft: { label: 'Draft', tone: 'gray' },
    active: { label: 'Active', tone: 'mint' },
    archived: { label: 'Archived', tone: 'rose' },
  },
  stock: {
    in: { label: 'In stock', tone: 'mint' },
    low: { label: 'Low stock', tone: 'amber' },
    out: { label: 'Out of stock', tone: 'rose' },
  },
  movement: {
    opening: { label: 'Opening stock', tone: 'gray' },
    purchase: { label: 'Purchase', tone: 'mint' },
    sale: { label: 'Sale', tone: 'brand' },
    cancel: { label: 'Order cancelled', tone: 'blue' },
    return: { label: 'Return', tone: 'blue' },
    adjustment: { label: 'Adjustment', tone: 'amber' },
    damage: { label: 'Damage', tone: 'rose' },
  },
  vendor: {
    applied: { label: 'Applied', tone: 'blue' },
    approved: { label: 'Approved', tone: 'mint' },
    rejected: { label: 'Rejected', tone: 'rose' },
    inactive: { label: 'Inactive', tone: 'gray' },
  },
  purchase: {
    draft: { label: 'Draft', tone: 'amber' },
    received: { label: 'Received', tone: 'mint' },
    cancelled: { label: 'Cancelled', tone: 'rose' },
  },
  review: {
    pending: { label: 'Pending', tone: 'amber' },
    approved: { label: 'Approved', tone: 'mint' },
    rejected: { label: 'Rejected', tone: 'rose' },
  },
  message: {
    new: { label: 'New', tone: 'blue' },
    replied: { label: 'Replied', tone: 'mint' },
    closed: { label: 'Closed', tone: 'gray' },
  },
  /** Customers and staff. */
  account: {
    active: { label: 'Active', tone: 'mint' },
    blocked: { label: 'Blocked', tone: 'rose' },
  },
  subscriber: {
    subscribed: { label: 'Subscribed', tone: 'mint' },
    unsubscribed: { label: 'Unsubscribed', tone: 'gray' },
  },
  post: {
    draft: { label: 'Draft', tone: 'gray' },
    published: { label: 'Published', tone: 'mint' },
  },
  /** For booleans. */
  active: onOff('Active', 'Off'),
  visible: onOff('Visible', 'Hidden'),
  yesNo: onOff('Yes', 'No'),
} as const satisfies Record<string, Record<string, StatusInfo>>;

export type StatusSet = keyof typeof STATUS_SETS;
export type StatusValue<S extends StatusSet> = Extract<keyof (typeof STATUS_SETS)[S], string>;

/** Options for a status filter or select, in the order of the set. */
export const statusOptions = (set: StatusSet): { value: string; label: string }[] =>
  Object.entries<StatusInfo>(STATUS_SETS[set]).map(([value, { label }]) => ({ value, label }));
