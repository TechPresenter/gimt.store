import type { Metadata } from 'next';
import { BookingList } from '@/components/admin/ops/shipping/booking-list';

export const metadata: Metadata = { title: 'Courier bookings' };
export default function BookingsPage() {
  return <BookingList />;
}
