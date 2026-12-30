import { LibraryView } from '@/components/account/library-view';
import { buildMetadata } from '@/lib/seo';
import { routes } from '@/lib/urls';

export const generateMetadata = () => buildMetadata({ title: 'My e-books', path: routes.library, noindex: true });

export default function LibraryPage() {
  return <LibraryView />;
}
