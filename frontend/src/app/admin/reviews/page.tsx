import type { Metadata } from 'next';
import { ReviewList } from '@/components/admin/ops/customers/review-list';

export const metadata: Metadata = { title: 'Reviews' };
export default function ReviewsPage() {
  return <ReviewList />;
}
