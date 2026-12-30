import { QuotesView } from '@/components/account/quotes-view';
import { buildMetadata } from '@/lib/seo';
import { routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'Bulk quotes', path: routes.accountQuotes, noindex: true });

export default function AccountQuotesPage() {
  return <QuotesView />;
}
