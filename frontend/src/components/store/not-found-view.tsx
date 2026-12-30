import { SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Pill } from '@/components/ui/badge';
import { isOn, pathIsOn } from '@/lib/design/features';
import { getSite } from '@/lib/site';
import { routes } from '@/lib/urls';
import { SearchBox } from './search-box';

const LINKS = [
  { href: routes.category('books-textbooks'), label: 'Books' },
  { href: routes.ebooks, label: 'E-books' },
  { href: routes.exams, label: 'Exam preparation' },
  { href: routes.category('school-college-stationery'), label: 'Stationery' },
  { href: routes.offers, label: 'Offers' },
  { href: routes.trackOrder, label: 'Track an order' },
  { href: routes.help, label: 'Help center' },
];

export async function NotFoundView() {
  const { features } = await getSite();
  return (
    <div data-missing className="container-page py-10 sm:py-14">
      <EmptyState
        heading="h1"
        icon={<SearchX />}
        title="We could not find that page"
        text={`The link may be old, or the product may have been removed. ${isOn(features, 'search') ? 'Try a search, or start' : 'Start'} from one of these pages.`}
        className="max-w-xl py-0 sm:py-0"
        action={
          <>
            <SearchBox className="w-full max-w-lg text-left" />
            <div className="flex flex-wrap justify-center gap-2">
              {LINKS.filter(({ href }) => pathIsOn(features, href)).map(({ href, label }) => (
                <Pill key={href} href={href}>
                  {label}
                </Pill>
              ))}
            </div>
            <Button href="/">Go to the homepage</Button>
          </>
        }
      />
    </div>
  );
}
