import type { CourierBooking, CourierStatus } from '@/types/admin';

const CLOSED: readonly CourierStatus[] = ['refused', 'delivered', 'returned', 'cancelled', 'lost'];

/** A parcel that is booked, or may be, and has not come to its end. An order has one of these at most. */
export const isOpenBooking = ({ status }: Pick<CourierBooking, 'status'>) => !CLOSED.includes(status);

/** Couriers used in India. `{n}` in the address is replaced by the tracking number; without it the courier's tracking page opens. */
const COURIERS: Record<string, string | null> = {
  Delhivery: 'https://www.delhivery.com/track-v2/package/{n}',
  'Blue Dart': 'https://www.bluedart.com/tracking',
  DTDC: 'https://www.dtdc.com/track-your-shipment/',
  Xpressbees: 'https://www.xpressbees.com/shipment/tracking?awbNo={n}',
  Ekart: 'https://ekartlogistics.com/shipmenttrack/{n}',
  'India Post': 'https://www.indiapost.gov.in/',
  'Amazon Shipping': 'https://track.amazon.in/tracking/{n}',
  Shadowfax: 'https://tracker.shadowfax.in/#/',
  Trackon: 'https://trackon.in/',
  'The Professional Couriers': 'https://www.tpcindia.com/',
  'Own delivery': null,
};

export const COURIER_NAMES = Object.keys(COURIERS);
export const trackingUrlOf = (courier: string, trackingNumber: string): string | null => COURIERS[courier]?.replace('{n}', encodeURIComponent(trackingNumber.trim())) ?? null;
