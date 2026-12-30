import type { Author } from '@/types/api';
import { AuthorPortrait } from '@/components/shop/author-portrait';
import { listingMetadata, ListingPage, loadListing } from '@/components/shop/listing';
import type { SearchParams } from '@/components/shop/listing-query';
import { PageHeader } from '@/components/shop/page-header';
import { apiGet } from '@/lib/api-server';
import { notFoundOrRedirect } from '@/lib/redirects';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

type Props = PageProps<'/author/[slug]'>;

async function load(params: Props['params'], searchParams: SearchParams) {
  const { slug } = await params;
  const author = await apiGet<Author>(`/authors/${encodeURIComponent(slug)}`);
  if (!author) return notFoundOrRedirect(routes.author(slug));
  const listing = await loadListing({ base: routes.author(author.slug), fixed: { author: author.slug } }, searchParams);
  return { author, listing };
}

export async function generateMetadata({ params, searchParams }: Props) {
  const { author, listing } = await load(params, searchParams);
  return listingMetadata(listing, { title: `Books by ${author.name}`, description: author.bio ?? `Buy books by ${author.name} on GIMT.Store.`, image: author.photo });
}

export default async function AuthorPage({ params, searchParams }: Props) {
  await requireFeature('authors');
  const { author, listing } = await load(params, searchParams);
  return (
    <ListingPage
      listing={listing}
      name={`Books by ${author.name}`}
      breadcrumbs={[{ name: 'Books', url: routes.category('books-textbooks') }, { name: author.name, url: listing.base }]}
      header={<PageHeader title={`Books by ${author.name}`} description={author.bio} total={author.product_count} tint="var(--color-soft)" media={<AuthorPortrait name={author.name} photo={author.photo} className="size-16 text-xl sm:size-24 sm:text-3xl" />} />}
      emptyTitle={`No books by ${author.name} right now`}
    />
  );
}
