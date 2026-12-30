import { BookCopy, Search, Tag, TrendingUp, UserRound } from 'lucide-react';
import { headers } from 'next/headers';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { ProductCard, SearchSuggest } from '@/types/api';
import { listingMetadata, ListingPage, loadListing } from '@/components/shop/listing';
import { ProductRow } from '@/components/shop/product-row';
import { SearchTracker } from '@/components/shop/search-tracker';
import { ProductRail } from '@/components/store/product-rail';
import { Alert } from '@/components/ui/alert';
import { Pill } from '@/components/ui/badge';
import { apiGetOr } from '@/lib/api-server';
import { getSite, requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

type Props = PageProps<'/search'>;
const NO_MATCHES: SearchSuggest = { products: [], categories: [], authors: [], brands: [], popular: [] };
// Every search has its own words, so nothing is gained by keeping answers. The API counts and limits searches per visitor.
const load = async (searchParams: Props['searchParams']) => loadListing({ base: '/search', revalidate: 0, visitor: (await headers()).get('x-forwarded-for') ?? undefined }, searchParams);

/** 10 or 13 digits, however they are grouped. */
const isIsbn = (q: string) => /^(\d{9}[\dX]|97[89]\d{10})$/i.test(q.replace(/[\s-]/g, ''));

export async function generateMetadata({ searchParams }: Props) {
  const listing = await load(searchParams);
  return listingMetadata(listing, {
    title: listing.query.q ? `Search results for “${listing.query.q}”` : 'Search the Store',
    description: 'Search books, e-books, stationery and study gear by title, author, publisher, exam or ISBN.',
    noindex: true,
  });
}

export default async function SearchPage({ searchParams }: Props) {
  await requireFeature('search');
  const listing = await load(searchParams);
  const { products, meta, total } = listing;
  const { q } = listing.query;
  const corrected = meta.did_you_mean;
  const [suggest, site] = await Promise.all([apiGetOr<SearchSuggest>('/search/suggest', NO_MATCHES, { query: { q: corrected ?? q } }), getSite()]);
  const exact = q && isIsbn(q) && !corrected && products.length === 1 ? products[0] : undefined;
  const similar = exact ? await apiGetOr<ProductCard[]>(`/products/${exact.slug}/related`, []) : [];
  const links = [
    ...suggest.categories.map((c) => ({ href: c.url, name: c.name, icon: <Tag size={14} aria-hidden /> })),
    ...suggest.authors.map((a) => ({ href: routes.author(a.slug), name: a.name, icon: <UserRound size={14} aria-hidden /> })),
    ...suggest.brands.map((b) => ({ href: routes.brand(b.slug), name: b.name, icon: <BookCopy size={14} aria-hidden /> })),
  ];

  const askUs = (
    <>
      Looking for a book we do not list?{' '}
      <Link href={routes.contact} className="font-semibold text-brand-700 hover:underline">
        Ask us
      </Link>{' '}
      and we will try to get it.
    </>
  );

  const pills = (title: string, items: { href: string; name: string; icon?: ReactNode }[]) =>
    items.length > 0 && (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <h2 className="shrink-0 text-sm">{title}</h2>
        <ul className="flex flex-wrap gap-2">
          {items.map((item) => (
            <li key={item.href}>
              <Pill href={item.href} icon={item.icon}>
                {item.name}
              </Pill>
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <ListingPage
      listing={listing}
      name="Search results"
      breadcrumbs={[{ name: 'Search', url: '/search' }]}
      header={
        <header className="space-y-4">
          <h1 className="text-[22px] leading-tight font-extrabold text-ink-950 sm:text-[28px]">
            {q ? (
              <>
                Results for <span className="[overflow-wrap:anywhere] text-brand-700">“{q}”</span>
              </>
            ) : (
              'Search the store'
            )}
          </h1>
          {q && <SearchTracker term={q} results={corrected || meta.partial ? 0 : total} />}
          {corrected && (
            <Alert tone="info">
              Nothing matches “{q}” exactly. {total > 0 ? 'These are the results for' : 'Did you mean'}{' '}
              <Link href={routes.search(corrected)} className="font-semibold text-brand-700 underline underline-offset-2">
                {corrected}
              </Link>
              .
            </Alert>
          )}
          {meta.partial && (
            <Alert tone="info">
              No product has all these words. The ones below have some of them. {askUs}
            </Alert>
          )}
          {!q && <p className="text-sm">Type a title, author, publisher, exam or ISBN in the search box at the top.</p>}
          {q ? pills('Go straight to', links) : pills('Popular searches', suggest.popular.map((term) => ({ href: routes.search(term), name: term, icon: <TrendingUp size={14} aria-hidden /> })))}
          {!q && pills('Categories', site.categories.map((c) => ({ href: c.url, name: c.name })))}
          {exact && (
            <section aria-label="ISBN match" className="rounded-2xl bg-brand-50 p-3 sm:p-4">
              <p className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold text-brand-800">
                <Search size={15} aria-hidden /> This is the book with ISBN {q}
              </p>
              <ProductRow product={exact} priority />
            </section>
          )}
        </header>
      }
      instead={exact && <ProductRail label="Similar products" title="Similar titles" icon="/images/icons/target.webp" products={similar} viewAll={routes.shop} />}
      emptyTitle={q ? `We found nothing for “${q}”` : undefined}
      emptyText={<>Check the spelling, use fewer words, or search by ISBN. {askUs}</>}
    />
  );
}
