import type { Collection } from '@/types/api';
import { listingMetadata, ListingPage, loadListing } from '@/components/shop/listing';
import type { SearchParams } from '@/components/shop/listing-query';
import { PageHeader } from '@/components/shop/page-header';
import { Pill } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icon';
import { MediaImage } from '@/components/ui/media-image';
import { apiGet, apiGetOr } from '@/lib/api-server';
import { TName } from '@/lib/i18n';
import { notFoundOrRedirect } from '@/lib/redirects';
import { requireFeature } from '@/lib/site';
import { routes } from '@/lib/urls';

type Props = PageProps<'/collection/[slug]'>;

async function load(params: Props['params'], searchParams: SearchParams) {
  const { slug } = await params;
  const collection = await apiGet<Collection>(`/collections/${encodeURIComponent(slug)}`);
  if (!collection) return notFoundOrRedirect(routes.collection(slug));
  const listing = await loadListing({ base: routes.collection(collection.slug), fixed: { collection: collection.slug } }, searchParams);
  return { collection, listing };
}

export async function generateMetadata({ params, searchParams }: Props) {
  const { collection, listing } = await load(params, searchParams);
  return listingMetadata(listing, {
    title: collection.seo_title ?? collection.name,
    description: collection.seo_description ?? collection.description ?? collection.tagline ?? `${collection.name} on GIMT.Store: books, e-books, stationery and study gear.`,
    image: collection.image,
  });
}

export default async function CollectionPage({ params, searchParams }: Props) {
  await requireFeature('collections');
  const { collection, listing } = await load(params, searchParams);
  const others = (await apiGetOr<Collection[]>('/collections', [])).filter((c) => c.id !== collection.id && c.product_count > 0);
  return (
    <ListingPage
      listing={listing}
      name={collection.name}
      breadcrumbs={[{ name: 'Collections', url: routes.collections }, { name: collection.name, url: listing.base }]}
      header={
        <PageHeader
          title={<TName slug={collection.slug}>{collection.name}</TName>}
          description={collection.description ?? collection.tagline}
          total={listing.filtered ? collection.product_count : listing.total}
          tint={collection.tint ?? '#f2e4fb'}
          media={
            <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-surface text-brand-600 shadow-card sm:size-20">
              {collection.image ? <MediaImage src={collection.image} alt="" width={96} height={96} preload className="size-11 object-contain sm:size-16" /> : <Icon slug={collection.slug} name={collection.icon} size={32} />}
            </span>
          }
        />
      }
      footer={
        others.length > 0 && (
          <nav aria-label="More collections">
            <h2 className="mb-3 text-lg sm:text-xl">More collections</h2>
            <ul className="flex flex-wrap gap-2">
              {others.map((c) => (
                <li key={c.id}>
                  <Pill href={routes.collection(c.slug)}>
                    <TName slug={c.slug}>{c.name}</TName>
                  </Pill>
                </li>
              ))}
            </ul>
          </nav>
        )
      }
    />
  );
}
