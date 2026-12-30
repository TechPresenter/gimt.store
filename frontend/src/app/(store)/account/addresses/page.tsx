import { AddressesView } from '@/components/account/addresses-view';
import { buildMetadata } from '@/lib/seo';
import { routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'Addresses', path: routes.addresses, noindex: true });

export default function AddressesPage() {
  return <AddressesView />;
}
