import type { Metadata } from 'next';
import { CouponList } from '@/components/admin/ops/offers/coupon-list';

export const metadata: Metadata = { title: 'Coupons' };
export default function CouponsPage() {
  return <CouponList />;
}
