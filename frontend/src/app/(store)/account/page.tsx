import { OverviewView } from '@/components/account/overview-view';
import { buildMetadata } from '@/lib/seo';
import { routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'My account', path: routes.account, noindex: true });

export default function AccountPage() {
  return <OverviewView />;
}
