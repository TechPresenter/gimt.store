import type { TermDetail } from '@/types/api';
import { listingMetadata, ListingPage, loadListing } from '@/components/shop/listing';
import { splitSlugs, type SearchParams } from '@/components/shop/listing-query';
import { PageHeader } from '@/components/shop/page-header';
import { apiGetOr } from '@/lib/api-server';
import { routes } from '@/lib/urls';

const source = { base: routes.shop };

export const generateMetadata = async ({ searchParams }: PageProps<'/shop'>) =>
  listingMetadata(await loadListing(source, searchParams), {
    title: 'All Products: Books, E-books, Stationery and More',
    description: 'Browse every book, e-book, stationery item, study gadget and STEM kit on GIMT.Store. Filter by class, exam, subject, publisher and price.',
  });

/** Subjects and boards have no page of their own; links to them arrive here as ?subject=physics. */
async function onlyTerm(searchParams: SearchParams): Promise<TermDetail | null> {
  const entries = Object.entries(await searchParams).filter(([key]) => key !== 'page' && key !== 'sort');
  const [key, value] = entries.length === 1 ? entries[0]! : [];
  if ((key !== 'subject' && key !== 'board' && key !== 'language') || typeof value !== 'string' || splitSlugs(value).length !== 1) return null;
  return apiGetOr<TermDetail | null>(`/terms/${key}/${encodeURIComponent(value)}`, null);
}

export default async function ShopPage({ searchParams }: PageProps<'/shop'>) {
  const [listing, term] = await Promise.all([loadListing(source, searchParams), onlyTerm(searchParams)]);
  const title = term ? `${term.name}: books and study material` : 'All Products';
  return (
    <ListingPage
      listing={listing}
      name={title}
      breadcrumbs={[{ name: 'All products', url: routes.shop }]}
      header={<PageHeader title={title} description={term?.description ?? 'Everything we stock, from textbooks and exam guides to notebooks, calculators and robotics kits.'} />}
    />
  );
}
