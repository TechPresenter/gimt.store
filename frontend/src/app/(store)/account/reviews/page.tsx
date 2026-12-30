import { ReviewsView } from '@/components/account/reviews-view';
import { buildMetadata } from '@/lib/seo';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'My reviews', path: routes.accountReviews, noindex: true });

export default async function AccountReviewsPage() {
  await requireFeature('reviews');
  return <ReviewsView />;
}
